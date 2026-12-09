# Fork 说明：多后端预算与本机可运行性

本仓库是 [Ainxin-1/dsh-local-models](https://github.com/Ainxin-1/dsh-local-models) 的 fork（上游 MIT，单提交骨架实现）。
上游把「显存预算」等同于「NVIDIA 显卡」，因此没有 NVIDIA 卡的机器一打开就是「没有探测到 NVIDIA 显卡」，模型能添加但不能启动。
这个 fork 的目标只有一个：**让非 NVIDIA 机器（本机是 AMD Radeon 780M 核显 + Vulkan）也能跑起来，同时不破坏上游已有的 CUDA 路径。**

## 改了什么

### 1. 预算探测不再绑定 NVIDIA
`detectHardware()` 依次尝试三条来源，返回 `{ vramMiB, freeMiB, source, name, backend }`：

| source | 来源 | 说明 |
| --- | --- | --- |
| `nvidia-smi` | `--query-gpu=name,memory.total,memory.free` | 独占显存池，与原实现一致 |
| `rocm-smi` | `--showmeminfo vram` + `--showmeminfo gtt` | 独显看 VRAM，核显的 512 MB 切分只是零头，真正可用的是 GTT（系统内存），因此取 `min(VRAM 剩余 + GTT 剩余, MemAvailable × 0.85)`，避免把同一块内存算两遍 |
| `system-ram` | `/proc/meminfo` 的 `MemAvailable`，回退 `os.freemem()` | 完全没有加速器时的 CPU 预算 |

`vramOverrideMiB` 可以覆盖任何探测结果——驱动读不出来的时候，只有用户知道卡上还有多少。

### 2. 启动参数可配置，并且强校验
- `backend`：`auto` 交给 llama-server 自己选后端；`cpu` 强制 `gpuLayers = 0`（没有受支持加速器时唯一能跑的模式）。
- `device`：传给 `--device`，例如 `Vulkan0`。
- `gpuLayers`：覆盖推荐层数。
- `extraArgs`：逐项追加 argv，不做 shell 拆分，用于本插件没有建模的参数。
- `launchParams()` 现在校验 `contextSize`（整数且 ≥ 512）、`kvType`（必须在 `f16/q8_0/q4_0` 内）、`gpuLayers`（非负整数）。
  改动之前，在没有 `launch` 的记录上切一次思考开关就会写出 `--ctx-size undefined`，llama-server 报的解析错误离真正原因很远；现在失败会落到 `launchFailures`，面板直接显示原因。

### 3. 二进制自动发现
`resolveServerExe()` 依次找：配置里的 `serverExe` → 环境变量 `LLAMA_SERVER` → `<模型目录>/bin/llama-server` → `PATH`。
所以系统级安装的 llama.cpp 不需要任何配置就能用；都找不到时，状态接口给出 `serverExeFound: false`，面板列出所有查找位置而不是只说「未配置」。

### 4. 孤儿进程回收跨平台
上游只用 `powershell` 读命令行，Linux 上 `ENOENT` 被吞掉，结果是：进程没被杀、记录却被删了——进程继续占着端口，而插件再也找不到它。
现在 Linux 读 `/proc/<pid>/cmdline`，macOS 用 `ps -o command=`，Windows 保留 powershell；**命令行读不出来时保留记录**（没有证据就不能当作「不是我们的」）。
端口释放也不再是用 `waitReady(port, 1)` 问一次（1 ms 预算，装饰性），改为最多 20 × 250 ms 的探测。

### 5. 进程组收尾
POSIX 下 `killTree` 改为 `process.kill(-pid, 'SIGTERM')`，5 秒后 `SIGKILL`，而不是只 SIGTERM 单个 pid——子进程被 spawn 时是 detached 的，它自己就是进程组组长，只杀 leader 会把工作线程和子进程留下。

### 6. 密钥不落 argv
局域网模式生成的 API key 写到 `<模型目录>/server-<id>.keys`（`0600`）并用 `--api-key-file` 传递；文件写失败才回退 `--api-key`。同时 `models.json` 以 `0600` 写入（默认 0644 时，同机其他用户可以直接读走 key）。

### 7. 细节
- 模型 id 用 `randomUUID()`，不再用 `Date.now().toString(36)`（同一毫秒内连点两次添加会撞 id）。
- `status` 返回 `hardware`（含 `source`/`name`/`backend`）与 `launchFailures`，面板据此显示预算来源与失败原因。

## 本机实测（AMD Radeon 780M / RADV PHOENIX / Vulkan）

```
runtime/vulkan/llama-server --version
  → version: 1.1.1-dev (build 13070, commit b40e0def7)
runtime/vulkan/llama-server --list-devices
  → Vulkan0: AMD Radeon 780M Graphics (RADV PHOENIX) (12163 MiB, 7252 MiB free)
```

用 Qwen3-1.7B-Q4_K_M（1056 MB）跑通完整链路：

```
inspect  hardware = rocm-smi / Vulkan / 可用预算 6.3 GB
         plan     = 32768 ctx, kv q4_0, 28/28 层, 预计 2.16 GB, 全量放得下
start    → pid 起在 8210，--ctx-size 32768 --cache-type-k q4_0 -ngl 28
health   → {"status":"ok"}
/v1/models → id = 模型 id，n_ctx 32768，Q4_K - Medium
/v1/chat/completions → 200，25 tokens，prompt 31.9 tok/s（1.7B Q4，Vulkan）
stop     → 已停止，端口释放
```

同一台机器上，上游版本在这一步会停在「没有探测到 NVIDIA 显卡」。

## 配置示例

```yaml
- id: dsh-local-models
  name: dsh-local-models
  config:
    modelsDir: local-models
    serverExe: /path/to/llama-server
    portStart: 8200
    threads: 8
    backend: auto        # auto | cpu
    device: ''           # 例如 Vulkan0
    gpuLayers: null      # null = 按预算计算
    vramOverrideMiB: 0   # 0 = 用探测值
    extraArgs: []
    startupTimeoutMs: 180000
    attachProjector: true
    autoStart: false
```

## 已知限制
- 核显的预算等于「系统还能给出多少内存」，探测值随系统负载浮动，所以同一模型在空闲与满载时推荐的上下文可能不同。
- 预算里固定的 `RESERVE_MIB = 700`（桌面合成 + 计算缓冲区）是按 27B + 64K 的实测留的；小模型上偏保守，想要更大上下文可以调 `vramOverrideMiB`。
- `--flash-attn on` 在 Vulkan 后端目前可用，但不同驱动版本表现不一；出问题时用 `extraArgs: ['--flash-attn', 'off']` 退回。

## 一键安装脚本

`install.sh` 把「装二进制 + link 插件 + 写配置」收成一条命令，运行时只依赖 bash 3.2+ 与 node（不依赖 jq / python）。

- 平台识别：`uname -s` → linux / macos / windows（MINGW、MSYS、CYGWIN 都归为 windows），`uname -m` → x64 / arm64。Windows 下用 `cygpath -m` 把路径转成 node 能接受的形态。
- 后端选择：macOS 直接 metal；否则有 `nvidia-smi` 走 cuda，有 `vulkaninfo` 走 vulkan，最后才 rocm，都没有则 cpu。Vulkan 排在 rocm 前面是有意的：ROCm 只覆盖部分 gfx 型号（780M 的 gfx1103 不在官方支持列表里），自动挑它更容易装到跑不起来的构建。
- 资产匹配：读 `api.github.com/repos/ggml-org/llama.cpp/releases/tags/<build>`，用正则匹配 `browser_download_url`，例如 linux x64 vulkan 匹配 `bin-ubuntu-vulkan-x64\.tar\.gz`。tar.gz 用 `tar --strip-components=1`，zip 用 `unzip`，没有 unzip 的 Windows 退回 PowerShell `Expand-Archive`。
- 落点：`$DSH_HOME/local-models/bin/llama-server`，正好是本 fork 的二进制自动发现路径之一，所以写进配置的 `serverExe` 只是显式化，把整个目录搬走也不会坏。
- 配置层：用 `# >>> dsh-local-models installer <<<` / `# <<< ... <<<` 标记包裹，重跑只替换标记之间那一段，用户自己写的其它条目既不会被删也不会被重排。
- 幂等：已有可用二进制（受管目录 / 配置里的 serverExe / PATH）就跳过下载，`--force` 才重下。
- `--uninstall` 反向操作；`--purge` 连 `$DSH_HOME/local-models` 一起删。

分支验证记录（本机，Linux x64 + AMD 780M）：

```
dry-run      资产匹配到 llama-b13070-bin-ubuntu-vulkan-x64.tar.gz，打印 8 条将执行的命令
全新安装      下载 → 解压 99 MB 到 local-models/bin → 写入 profile → --list-devices 报 Vulkan0: 780M (12163 MiB)
重跑          走「已有托管 llama-server」分支，配置层标记数仍为 1，package.json 依赖数不变
模型登记      --model-url file:///…/dummy.gguf → models.json 权限 0600，path 无日志污染
卸载          --uninstall --purge 后 store 目录消失、dependencies 与 bundles 恢复原样
```
### 模型下载：国内镜像与任意仓库

- 内置表 23 条（`./install.sh --list-models`），每行 `alias|repo|file|字节数|说明`，全部 Q4_K_M；字节数用于下载完成后 `wc -c` 校验，避免半截文件被登记成模型。
- `--mirror auto`（默认）的尝试顺序：`$HF_ENDPOINT` → `hf-mirror.com` → `modelscope.cn` → `huggingface.co`，前一个失败自动换下一个，`awk '!seen[$0]++'` 去重。也可显式 `--mirror hf-mirror|modelscope|huggingface`。
- ModelScope 的地址形态是 `/models/<repo>/resolve/master/<file>`，HF 是 `/resolve/main/<file>`，两者分开生成，不能简单换域名。
- 断点续传：先写 `<file>.part`，`curl -fL --http1.1 --retry 5 --retry-delay 3 --retry-all-errors -C -`，校验通过才 `mv` 成正式文件；换源时复用同一份 `.part`。强制 http1.1 是因为部分 CDN 会对 HTTP/2 发 RST（35B 下载实测 `curl: (92) HTTP/2 stream 1 reset by server`）。
- 非 tty 时进度条换成 `-sS`，否则日志里会塞进几百行井号。
- 多片模型用逗号分隔（`--model-file a-00001-of-00002.gguf,b-00002-of-00002.gguf`），只登记第一片，其余分片由 llama.cpp 自己找。
- 实测（千兆宽带）：hf-mirror 396 MB / 18 s（≈22 MB/s），ModelScope 1.1 GB / 95 s（≈12 MB/s）；41 MB 残片续传至 491400032 字节校验通过。
### 市场标签：面板内下载

- 同一张 23 条模型表搬进宿主侧 `CATALOG`（index.js 模块级常量），client 端只读 `catalog` op 的返回，不在 UI 里硬编码任何仓库或文件名——两边同步只需改一处表。
- 新增三个 op：`catalog`（给每行附 `downloaded` / `registered` / `progress`）、`download`（立即返回 `{ok, file, total}`，传输在后台跑）、`downloadCancel`（`AbortController.abort`）。
- 进度上报不靠服务端状态机：`fetchInto` 在写盘时累加 `job.received`，client 每 1.5 s 拉一次 `catalog` 读这个数，速率由两次样本差分算。
- 续传与服务端一致：`.part` 存在就带 `Range: bytes=<已有字节>-`，只有 `206` 才 append，否则按覆盖重写——避免某些镜像忽略 Range 却回 200 把文件拼坏。
- 体积校验沿用表里的字节数，不符就删掉半截文件并报「体积不符」，不会把坏文件登记成模型。
- 下载完成后直接复用 `add` op 登记，所以下完立刻出现在「已安装」里，端口沿用设备终身固定规则。

### 搜索 Hugging Face：不限内置表

- 内置表只覆盖 23 个常用模型，其余靠搜索：新增 op `hfSearch`（`/api/models?limit&sort&direction=-1&filter=gguf&search=`）与 `hfFiles`（`/api/models/<repo>?blobs=true`，只留 `.gguf`，带 `size`）。
- `sort` 白名单 `downloads|likes|lastModified|trendingScore`，`limit` 夹在 1..50；`hfFiles` 的 repo 必须匹配 `^[\w.-]+\/[\w.-]+$`，否则直接报「仓库格式应为 owner/name」，避免把任意字符串拼进 URL 路径。
- API 请求走 `hfApiBases()`：`$HF_ENDPOINT` → `hf-mirror.com` → `huggingface.co`。镜像站通常只代理文件、不带 `/api`，所以搜索会在 404 后自动落回官方域名；**文件下载仍走原来的镜像顺序**，两件事分开。
- 鉴权：`hfAuthHeader(cfg)` 只在配置了 `hfToken`（或 `$HF_TOKEN` / `$HUGGING_FACE_HUB_TOKEN`）时加 `authorization: Bearer …`；401/403 时返回的提示直接说「需要访问令牌」，不静默失败。
- 任意文件下载复用 `downloadEntry({alias, repo, file, bytes})`：`bytes` 允许为 0（HF 上由脚本构建的仓库常常没有 size），此时跳过字节校验而不是猜；落盘位置仍是 `<模型目录>/<文件名>.gguf`，与目录下载同一套续传/换源/登记逻辑。
- 进度复用 `catalog` 返回的 `jobs` 数组（非目录下载没有 `entries` 行可挂）：`{alias, state, received, total, error, url}`，client 用 `alias === repo + '/' + file` 对上单个文件行。
- 面板侧：搜索框 + 排序下拉 + 结果行（`↓ 335.2k · ♥ 152 · text-generation`），点一行展开文件列表，每个文件独立的下载/取消/进度；内置目录移到下方，标题「内置目录（离线可选）」。

### 接入中转站：一条命令写 provider

- 目标不是「支持某个中转站」，而是「任意 OpenAI 兼容端点」：`tools/connect-relay.mjs` 只认 `GET /v1/models` 这一条约定，默认值指向 `https://dev.lain42.top/relay/v1`。
- 写 provider 靠缩进扫描而不是 YAML 解析：在 `^ {4}providers:` 下面找 `^ {6}<id>:` 到下一个缩进 ≤6 的行作块边界，命中就整段替换、没命中就插到 `providers:` 之后（跳过紧跟的注释行）。这样 profile 里 2000 行手写 YAML 的注释、顺序、`!!js` 表达式一条都不动。
- 替换前先 `extractExtras()`：把旧块里除 `displayName/apiKeyEnv/api/baseURL/models` 之外的字段（`retryPolicy`、`headers`、`compat`）原样搬到新块 `models:` 之前，避免刷新模型表顺手把重试策略抹掉。
- 模型清单默认做减法：`NON_CHAT = /embed|rerank|tts|asr|whisper|sdxl|flux|lyria|bge|clip|cosyvoice|sensevoice|image|audio|video/i`，实测 474 条里剔掉 85 条嵌入/重排/语音/生图条目，剩 389 条能真的对话；`--no-exclude` 可全量写入。
- 密钥只写变量名：`apiKeyEnv` 默认 `<ID 大写>_API_KEY`，密钥按 `--key` → `--key-file` → 环境变量 → `~/.dsh/.credentials.yaml` 的 `refs` 顺序取；`--save-key` 用 python3 + PyYAML 往 `refs` 里补一条（保留 0600）。
- `--api` 支持 `openai-completions` / `anthropic-messages` / `openai-responses`：relay 的 bundle 里同时出现 `/v1/chat/completions`、`/v1/messages`、`/v1/responses`，三种协议都能挂。
- 写完 `--verify` 真打一次 `/chat/completions`，返回内容、tokens、耗时一起打印——配置写错时这一步先炸，不用等重启才发现。
- 实测：`--id devlain42 --replace --verify --verify-model deepseek-v3.2` → 389 条模型写入 desktop profile，返回「在线」11 tokens / 3.73s；备份 `cordis.patch.yml.bak-relay-20261209T040652`。
- 独立脚本的价值是「不依赖宿主」：能本地跑、能 `curl | node --input-type=module -` 一把跑完、能改手写字段。面板里的同类功能见下一节，两者共用同一套过滤与命名规则，但写入路径不同。

### 面板内的「中转站」标签：不用重启

- 命令行版直接改 profile 文本，所以必须重启；面板版走宿主服务，写完立即生效：`configEditor.edit()` 改运行中的 `llm-pi-ai` 行，`credentials.set()` 写密钥，凭据服务随后 `notifyUpdated`，模型菜单当场刷新。
- 只开一个 op：`connect`（payload `{url, id, key, max}`），宿主侧对应 `connectProvider`。地址规范化 `endpointBase()`：补 scheme、去尾斜杠、缺 `/v1` 就补——面板里写 `dev.lain42.top/relay` 也能连上。
- 供应商 id 走 `providerIdOf()`（小写、非字母数字转连字符）：id 同时是配置键名和密钥变量前缀，乱填会把凭据库写成 `FOO/BAR_API_KEY` 这种没人认得的名字。
- 密钥处理与命令行版相反：面板里填了才写凭据库（`keyStored: true`），留空就沿用库里已有的 `<ID>_API_KEY`；端点公开时留空也能连，只是模型菜单里真正发请求时会 401。
- 错误分三类给出人话：HTTP 非 2xx（401/403 额外提示「这个端点需要密钥」）、响应不是 JSON（「这个地址不是 OpenAI 兼容端点？」）、id 非法（给出示例）。
- 与命令行版的取舍：面板版固定 `openai-completions`、不截断模型表（有多少写多少）、不能改 `retryPolicy`；需要这些就用脚本。
- 覆盖前先读旧行：`{...previous, displayName, apiKeyEnv, api, baseURL, models}`，把 `retryPolicy` / `headers` / `compat` 留给用户，返回 `keptFields` 让面板说明「保留了旧配置里的 retryPolicy」。命令行版的 `extractExtras()` 做的是同一件事，只是它面对文本、这里面对对象。
- 接入即验证：写完用第一个模型打一次 `chat/completions`（`max_tokens: 64`），失败就换下一个，最多 4 个。踩过的两个坑：`max_tokens: 8` 会被推理模型的思考块吃光，上游返回空 content，relay 报「neither text nor tool calls」，看着像端点坏了；`max_tokens: 64` 才够「先想再答」。另一类 502 是 relay 自己的池子坏了（`free:*` 报 `OPENROUTER_API_KEY not set`、`gemini-aistudio-pool-1` 报 404），重试别的模型能绕过，报告里也能把原因带出来。
- 实测（宿主模拟 + jsdom）：真实 relay `connect` → 389/474、`dropped` 85、密钥写入 39 字符、`verified` = `deepseek-v4.1-flash → 在线, 929 ms, 61 tokens`；`max: 3` 截断生效；错误地址回报「返回的不是 JSON」；面板 16 条断言（预填、三个输入、成功行、验证行、保留字段行、密钥变量、清空密钥、错误行）全绿。
- 测试坑：jsdom 里用原生 `Event('input')` 打不到 React 18 的 `onChange`（`seen=[]`，DOM 值变了状态没变），必须 `react-dom/test-utils` 的 `Simulate.change`；早先「通过」的搜索断言其实是空查询跑出来的假绿。

### 面板内安装运行时：装完插件就能用

- 动机：插件以前只有三条找二进制的路（`serverExe` / `LLAMA_SERVER` / `<模型目录>/bin` / `PATH`），全都没有时面板只能说「找不到 llama-server」。对没装过 llama.cpp 的人是死路，`install.sh` 又只覆盖命令行安装。
- `installRuntime` op（index.js，`installRuntime` + `findRuntimeBin`）：探测硬件 → 选后端 → 解析资产 → 下载 → 解包 → 连库一起装进 `<模型目录>/bin` → `chmod 755` → `--version` 校验。装完 `resolveServerExe()` 第一次查找就命中，无需改配置或重启宿主。
- 资产解析 `resolveRuntimeAsset`：先打 `api.github.com/repos/ggml-org/llama.cpp/releases/tags/<build>` 按正则挑资产（cuda / rocm 的名字带工具链版本，只能这样拿到），API 不可达时退到 `runtimeAssetName()` 的确定性表（vulkan / cpu / metal 的名字里没有版本号），两者都失败才报错。
- 表格与 `install.sh` 的 `asset_pattern()` 一一对应：linux x64 cuda/rocm/vulkan/cpu、linux arm64、macos arm64/x64、win x64 cuda/vulkan/cpu、win arm64。
- 下载源 `runtimeUrls()`：GitHub 直连 + `gh-proxy.com` + `ghfast.top`，与模型下载的镜像思路一致；进度复用 `fetchInto()`（Range 续传 + `.part`），面板每 5 秒从 `status.runtime` 读阶段与字节数。
- 解包：tar.gz 用 `tar -xzf`；zip 在 Windows 用 `powershell Expand-Archive`，其它平台用 `unzip`；解完递归最多 3 层找 `llama-server`，把同目录与上一层的 `*.so*` / `*.dylib` / `*.dll` 一起复制——只拷可执行文件会得到一个起不来的二进制。
- 校验：`--version` 的输出在 **stderr**（实测 b13070 的 banner 走 stderr），`stdout || stderr` 一起读；失败即 `state=error`，面板显示宿主返回的原因而不是「安装失败」四个字。
- macOS：`detectHardware()` 先判 `process.platform === 'darwin'`，用 `totalMem × 0.65` 作为统一内存预算，`source: 'unified-memory'`、`backend: 'metal'`；此前会被当成纯 CPU 机器，推荐参数一律按系统内存算。
- 新配置项 `llamaBuild`（默认空 = 内置 `b13070`），用来钉版本或升版本，不用改代码。
- 测试：`.test-runtime.mjs`（工作区，未入仓库）用假 `ctx` 起真实下载，36,641,397 字节 → 解包 → `bin/llama-server` → `--version` 得到 `version: 1.1.1-dev (build 13070, commit b40e0def7)`，`status.serverExeFound` 由 false 变 true；`ui-runtime.mjs`（jsdom）断言「缺运行时提示 → 按钮 → 进度 → 装上后按钮消失」四条全绿。

### 一键试用与接入失败提示：从「装上」到「能用」

- 动机：装好插件、装好运行时之后，新用户还要自己找模型、点添加、等推荐参数、点启动、再确认选择器里有它。四步里任何一步不懂就停在半路，而这条链路其实完全可以自动跑完。
- `quickstart` op（index.js，`quickstart`）：后台依次做「检查运行时 → 缺失就装 → 下载内置目录里最小的 Qwen3-0.6B（378 MB）→ 登记 → 启动」，每步复用已有的 `installRuntime` / `downloadModel` / `add` / `start`，不另写一套，所以这里能跑通就等于手动按钮能跑通。任务进度通过 `status.quickstart`（stage / received / total / error / modelId / port）暴露，HTTP 请求立即返回——400 MB 的下载不能挂在一个请求上。
- 下载与登记的顺序坑：`downloadEntry` 完成后自己会调 `add`，最初它在调 `add` **之前**就把 `job.state` 设成 `done`，于是 quickstart 看见 done 后又 `add` 一次，两条记录抢着写同一份 `models.json`，结果一个模型出现两行 provider。修法两层：`done` 移到 `add` 之后（`job.modelId` 一并记下），quickstart 在下载结束后先按路径重新查一次再决定是否登记。
- 接入失败不再静默：写 provider 依赖 `configEditor` 服务和一行 id 为 `llm-pi-ai` 的配置，宿主改名或换实现时注册会变成空操作，模型能跑但选择器里永远没有。现在 `status.provider`（每次轮询都重新检查，profile 级）与 `status.providerIssues`（按模型 id 记录最近一次注册失败原因，经 `noteProvider()` 在 5 个注册点统一收集）两个层面都会在面板上以红字出现，并提示仍可用卡片上的 `/v1` 地址。
- 面板：模型列表为空时，「添加本地模型」下面多一个「一键试用（自动装运行时 + 下载 Qwen3-0.6B + 启动）」，运行中显示阶段与字节；失败显示宿主原话。
- 实测（AMD 780M / Vulkan / 临时 DSH_HOME）：`status.provider.ok = true` → quickstart 下载 396,705,472 字节 → `stage=done「完成：模型已启动并接入模型选择器」` → `running[0].port=8500` → `/health {"status":"ok"}` → provider 只有一条 `local-m-b906275f-…`。把假 ctx 的配置编辑器换成没有 `llm-pi-ai` 行的版本后：`provider = {ok:false, error:"宿主里没有 llm-pi-ai 配置行…"}`、`providerIssues = {"m_b906275f-…":"找不到 llm-pi-ai 配置行，无法自动注册"}`。
- 教训：后台任务的「完成」必须定义成调用方能依赖的状态（文件在盘上**且**已登记），否则任何 watcher 都会和它抢同一个写入。
### 充值要留痕：余额回答不了「谁付了多少」

- 只有一个 `credits` 数字时，月底对账只能靠记忆：客户说「我充过 30 块」，你无法反驳也无法确认。
- 每笔 `saleKeyCredit` 现在都写一行 `{at, keyId, label, credits, balance, note}` 到 `state.saleTopups`，只保留最近 500 条——这是审计尾巴，不是数据库。
- 面板的 `+100` / `−100` 都会带上「充值备注」输入框里的文本；负数是退款，记录里同样留痕。
- `add: 0` 现在被拒绝（`充值金额必须是非零数字`）：一条金额为 0 的记录只会污染流水。
- 实测：`TOPUP1 100` → `TOPUP2 -30` → 顺序 `-30,100`（新→旧）→ `PERSISTED 2` → `BALANCE 70`。

### 状态文件：先写临时文件再 rename

- `models.json` 里装着所有客户密钥和余额。原来的 `writeFileSync(path, …)` 是先截断再写：进程在中间被杀、或者磁盘写满，留下的就是半截 JSON，下次 `load()` 读不出来等于**客户全部消失**。
- 改成写 `<path>.tmp-<pid>-<rand>` → `fsync` → `rename`。`rename` 在同一文件系统内是原子的，读者要么看到旧文件，要么看到新文件。
- 单测直接钉住三件事：写完不留临时文件、`JSON.stringify` 抛错时旧文件原样、连续 20 次覆盖每次都还能解析。
- 顺手把 `mode 0600` 保留到临时文件上：否则重命名之后密钥文件可能变成 0644。

### 销售端口自带 HTTPS：密钥不该走明文

- 没反代的卖家默认只能开 `http://`，而客户每次调用都在头里带 `Authorization: Bearer sk-…`：同一条 WiFi、同一个咖啡馆网络里谁都能抓到。与其在文档里反复叮嘱「请务必挂 TLS 反代」，不如让插件自己支持。
- 配 `saleTlsCert` / `saleTlsKey`（PEM 路径）就换成 `https.createServer`，一行配置；`urls`、接入说明里的地址自动从 `http://` 变 `https://`。
- 读不到证书**不静默降级**：`tls: false` + `tlsError` 会出现在 `saleState()` 和面板上。静默退回明文是最坏的一种「体贴」。
- 实测：`ENABLE true tls=true "https://127.0.0.1:8897/v1"`、`HTTPS_LANDING 200 true`、`HTTPS_ME 200`、明文打到 TLS 端口 `ECONNRESET`；故意写错路径 → `tls=false` + `读不到证书或私钥：ENOENT…` 且仍然 `STILL_HTTP 200`（不因配置错误把服务弄挂）。

### 在线试用：让客户自己领密钥

- 手动建密钥把拉新卡在你手上：客户得先加微信、你再去面板点一下。开放试用后，`POST /v1/trial {"email":"…"}` 直接回一把 `sk-` 密钥（只回一次），余额和日额度都是小值。
- 防刷是两侧的：**一个邮箱一辈子一次 + 一个地址每个窗口一次**。只限邮箱没用——邮箱字符串随便编；只限地址也没用——换 IP 就绕。
- 邮箱只存 `sha256` 摘要（`trialEmailKey`），登记表里没有地址原文：一张试用名单不该变成一张通讯录。
- `X-Forwarded-For` 是客户端自己写的，默认**不采信**（`saleTrustProxy: false`）。挂在反代后面必须显式打开，否则所有客户共用反代的 IP，第一个试用的人就把后面的全挡住了——反过来，不设这个开关就采信，等于白送绕过。
- 关闭时 `POST /v1/trial` 回 403 `trial_disabled`，`GET` 仍能读到条款（`enabled: false`），前端可以先问再显示按钮。
- 顺带补了 `/account` 客户自查页：客户粘密钥就能看到余额、周期额度、日额度、累计调用，不必先会写代码。
- 顺带补了销售端口的根路径落地页：客户把地址贴进浏览器看到的是价目表和 curl 示例，而不是 `404 unknown_route`。
- 实测（`trial-e2e.mjs`）：`GET_OFF 200 false` → `POST_DISABLED 403 trial_disabled` → `SET true` → `BAD_EMAIL 400` / `BAD_JSON 400` → `ISSUED 200 sk-p_Wy… 5 0.000007 3` → `TRIAL_CALL 200` → `EMAIL_USED 409 trial_email_used` / `IP_USED 429 trial_ip_used` → `LANDING 200 true true true` → `AFTER_RESET 200` → `CLOSED 403 trial_disabled`。
- 纯函数 `trialBlocked(trials, ip, emailKey, now, perIpMs)` 先查邮箱再查地址：同一个人重领应当读到「邮箱已领过」，而不是含糊的「今天领过了」。

### 日额度：按本地日历日自己归零

- 只有「累计额度」不够用：小客户按天买，卖方得每天手动点一次「归零」，忘一天就少收一天的钱。
- `dailyQuota` 与周期额度并存，判定顺序是 `rpm → 日额度 → 周期额度 → 余额`。都靠前的先拦，是因为越便宜的拒绝越该先发生：限流零成本、日额度只读一个整数、余额要算钱。
- 归零不需要定时器：`saleDayKey()` 取本地日历日（`2026-12-09`），授权和计费时各看一眼 `dailyDay`，不是今天就把 `dailySpent` 清零。没有后台任务，进程随时被杀也不丢。
- 纯函数 `saleDailyReached(entry, day)` 对「昨天超支」明确返回 false——不依赖那个副作用先跑过，否则重启后的第一个请求会被昨天的账挡住。
- 时区用本地日历日而不是 UTC：卖家在东八区，UTC 零点归零等于早上八点突然断客户。
- 实测（`daily-e2e.mjs`，假上游每次 5/7 tokens、输出价 1e6 让 1 token = 1 积分）：`CREATED 0.000007 0 2026-12-09` → `FIRST 200` → `SPENT_AFTER_FIRST 7` → `DAILY_BLOCK 403 daily_quota_exhausted` → 把 `dailyDay` 改成 `2000-01-01` 且塞进 `dailySpent: 5` → `NEXT_DAY 200 dailySpent=7`（是 7 不是 12，昨天的 5 被扔掉）→ `ME 200 {"daily_quota":0.000007,"daily_spent":7,"daily_day":"2026-12-09"}` → `CLEARED true` → `NO_DAILY_CAP 200 200`。
- `saleKeyQuota` 可以只改额度不发新密钥（`dailyQuota: null` 清掉），面板建密钥时多一个「日额度」输入框，密钥行显示「今日 x / y 积分（日期）」。

### 客户挂断：别让 GPU 为一个没人看的回答烧钱

- 客户断开时 Node 只会在 `res` 上发 `close`，模型进程完全不知道——它会继续把 4000 个 token 生成完，密钥照扣。这不是理论问题：一次误杀的 `curl` 就够。
- 现在 `res.on('close')` + `req.on('aborted')` 都挂上 `drop()`：立刻 `up.destroy()` 掐断上游，并按**已经发出去的字节**结算。
- 流式与非流式处理不同，因为信任模型不同：流式的 token 是一点点送出去的，按已送达部分计费；响应式（buffered）一个字节都还没给客户，整单不计费、不写流水。
- 有个容易踩的坑：事件可能在你挂监听**之前**就发生过（body 读得慢就够），错过了不会再响。所以挂完监听还要看 `res.destroyed`。但**不能**看 `req.destroyed`——入站请求读完 body 后自己就是 destroyed，判它等于把所有正常请求都当成挂断（实测表现：所有调用永远挂住不回）。
- 实测三种情形：完整流 `{"aborted":false,"stream":true,"p":40,"c":60}`；中途挂断 `{"aborted":true,"stream":true,"p":25,"c":25}` 且上游日志出现 `UPSTREAM_ABORTED`；响应式中途挂断 `rowsBefore=2 rowsAfter=2`（一条都没多）。
- `/v1/me` 对得上：两次调用 `requests: 2, tokens: [65, 85]`。

### 售卖代理只转发四个路由（白名单，不是透传）

- `SALE_ROUTES`（导出常量，`Object.freeze`）只含 `/v1/chat/completions`、`/v1/completions`、`/v1/embeddings`、`/v1/responses`；`saleRouteOf(pathname)` 查表，查不到直接 404 `unknown_route`。
- 为什么不写成正则透传：llama-server 还有 `/props`、`/metrics`、`/slots`、`/health` 这类运维端点，正则一放宽、或者上游哪天新增一条路由，客户就顺手看到了本该只属于本机的东西。白名单的默认值是「拒绝」。
- 上游卡死也不再吊着客户：`saleTimeoutMs`（默认 300000）到点回 504 `upstream_timeout`，并 `destroy()` 掉上游请求。实测把超时设成 150ms、上游故意慢 1200ms，客户端 165ms 拿到 504。
- 请求体上限 `saleMaxBodyMb`（默认 32）跟 `docs/PUBLIC-SALE.md` 里要求反代放行的 32MB 对齐——之前硬编码 8MB，等于反代放行的请求到这里被自己拒掉。
- 被拒的请求不计费也不进流水：`LEDGER_AFTER {"ok":true,"entries":[],"total":0}`。

### 客户走势：一行看清谁在突然放量

- `saleReport` 的 `top[]` 每项多一个 `days: [{date, credits}]`，只含有数据的日期（不补零，补零要靠日历，容易把时区算歪）；
- 面板用 8 级字符 `▁▂▃▄▅▆▇█` 画迷你柱，峰值归一到最高一级：`Math.round(v / peak * 7)`；
- 只画前三名——卖家要看的是「谁突然翻倍」，不是完整柱状图；
- 字符而不是 SVG：面板宽度由宿主决定，字符天然自适应、可复制到群里。

### 客户接入说明：卖的时候少打字

- 建密钥成功后，面板下方直接给出可复制的 Markdown：`BASE_URL`、`API_KEY`、一行 curl、计费口径、`/v1/me` 用法；老密钥点行内「说明」也能生成（明文只剩前缀，契约里写清「创建时显示一次」）。
- 文案在 `inviteFor()` 里生成，价格与 URL 都从 `sale.pricing` / `sale.urls` 现取——改价之后老文案不会继续报旧价。
- curl 写成单行、不折行：Markdown 里 `\` 续行粘到微信会断，单行反而能直接跑。
- `copyText()` 先判 `navigator.clipboard`，没有就提示手动选中；`navigator` 在旧 webview/脚本环境里可能整个缺失，所以是 `typeof navigator === 'undefined'` 而非 `!navigator.clipboard`。

### 额度：周期花费到顶就停

- 密钥字段 `quota`（null=不限）与 `spent`（本周期累计花费），判定收在导出的纯函数 `saleQuotaReached(entry)` 里，`test/sale-quota.test.mjs` 4 条覆盖边界（相等算到顶、缺 `spent` 当 0 而不是 NaN）。
- `saleAuthorize` 的顺序是 rpm → 额度 → 余额：拒绝必须零成本，额度用完不能先扣钱再报错。
- `saleKeyReset` 只清 `spent`，不动 `credits`——余额是钱，额度是周期，混在一起月底对不上账。

### 对外销售：每客户一把密钥（`salePort`）

- llama-server 只认一个 `--api-key`，所以「多人各一把」必须在它前面放代理。插件自己在 `salePort`（默认 8890）起一个 `node:http` 服务，监听 `0.0.0.0`，把 `/v1/chat/completions|completions|embeddings|responses` 与 `/v1/models` 转发给当前在跑的模型。
- 密钥库里只存 `sha256(key)` 与前缀：`saleView()` 返回的对象永远不含 hash，创建时把明文返回一次。比较用 `timingSafeEqual`，逐个比对等长 hex。
- 转发时 `Authorization` 被换成 `Bearer <model.apiKey>`，客户端密钥不出本机；`accept` 透传以便 SSE 流式回包原样转发。
- 计数只统计 2xx：`saleSettle()` 从响应里抓最后一个 `"usage":{…}`（非流式与流式同一条路径），没有 usage 就按 `estimateTokens()` 估算（CJK 1 字 1 token，其余 4 字 1 token）。写库节流 1 秒，聚合数字丢一秒无所谓。
- 错误码固定：`missing_key`/`invalid_key` 401、`model_not_allowed` 403、`model_not_found` 404、`unknown_route` 404、`too_large` 413、`bad_json` 400、`no_model_running` 503、`upstream_failed` 502。
- 状态与开关：`sale` / `saleEnable` / `saleKeyCreate` / `saleKeyToggle` / `saleKeyDelete`；`state.saleEnabled` 落盘，`ctx.effect` 在插件加载时按它自动恢复监听，卸载时 `closeSaleServer()`。
- 地址列表用 `networkInterfaces()` 里所有非回环 IPv4，EasyTier 的 `etlain42`、Tailscale、docker 网桥都会出现——接进虚拟局域网就能直接给对端 `http://10.x.x.x:8890/v1`。
- 实测（假上游，`sell-home` 临时 DSH_HOME）：无密钥 401、错密钥 401、正确密钥 200 且 usage 5/7 累加、`model=local/other` 404、`/v1/models` 返回 `local/m_test`；面板 jsdom 5 条断言（标签、状态、地址、新密钥、密钥行）全绿。
### 售卖计费：余额、限速、对账头

- 价格是 `saleCost(prompt, completion, inputPerM, outputPerM)`（index.js 导出，纯函数）：`(p×in + c×out) / 1e6`，`toFixed(6)` 后再转数字——余额头打印 6 位小数，账必须按同一精度记，否则面板与响应头对不上。
- 密钥 `credits` 为 `null` 表示不计量（保留旧行为：随便调）；为数字才是计量客户。`rpm` 为 0 表示不限速。
- `saleAuthorize` 先判 rpm 再判余额：反了的话，一个写坏了的客户端狂重试就能在 402 之前把一把有余额的密钥刷成负无穷——拒绝必须是零成本的。
- 滑动窗口在内存里（`saleHits: Map<digest, number[]>`，只留最近 60 秒），进程重启就清零；限速是防误用，不是账单依据。
- 非流式响应先缓冲再写头，这样才能带 `x-sale-credits` / `x-sale-balance`；SSE 必须边收边发（缓冲会把流式变成非流式），所以流式只在末尾结算，头里没有金额。缓冲上限 16 MiB，超了只丢响应体不丢账。
- 只对 2xx 计费：上游 4xx/5xx 是转发失败，不该让客户付钱。
- `saleKeyCredit` 支持负数（扣回/退款），`salePricing` 是全局价，密钥上的 `inputPerM`/`outputPerM` 覆盖它。
- 面板上的「+100」是充值快捷按钮：调同一套 `saleKeyCredit`，没有单独的充值接口。
- 一个前端坑：改价的两个输入框一开始各自 `setPricing({...pricing, x})`，两次快速输入都基于同一份旧 state，后一次把前一次覆盖成空，按钮就一直是 disabled。改成函数式更新 `setPricing((current) => ({...current, x}))` 才对——jsdom 里连改两个框能立刻抓到。
### 流水：一行一次调用

- `sale-ledger.jsonl` 落在 `<storeDir>/`，`appendFileSync` 一行一条，不重写整个文件；`mode: 0o600` 只在第一次创建时生效。
- 字段：`{at, keyId, label, prefix, model, promptTokens, completionTokens, credits, balance, stream}`。`balance` 为 `null` 表示不计量密钥。
- 记账必须在返回响应之前写盘：**计费不能节流**。早期版本 1 秒内只存一次 state，第二次调用既不扣钱也不计数——客户白调一次，账面上完全查不到。改成每次 `save(state)`，本地 GPU 的 QPS 下这点写盘成本可以忽略。
- 读到半行（进程被杀）时跳过该行而不是抛错：账单里少一行比整个接口 500 好。
- 面板「最近调用」是 `saleLedger` op 的 `limit: 20`，5 秒轮询刷新，按 `keyId` 过滤可以看单个客户的账。
- 实测（真 1.7B，plugin 自己起的 llama-server）：两次调用 `credits=0.001055/0.001037`，`balance` 4.998945→4.997908，`requests` 2、`promptTokens` 54、`completionTokens` 335，与流水逐条对得上；余额扣到负后 402。
- `GET /v1/me` 是客户自助查账：`saleAuthorize(req, soft=true)` 跳过 rpm 与余额判定，只验密钥。反过来的话，余额一耗尽客户就被 402 挡住，连「我还欠多少」都问不出来——账单接口不参与计费链路的风控。

### 流水轮转与对账单：账本不能无限长

- `writeLedger` 每次追加前调 `rotateLedger()`：`sale-ledger.jsonl` 超过 8 MB（`LEDGER_ROTATE_BYTES`）就改名成 `sale-ledger-YYYYMMDD-HHMMSS.jsonl`，只保留最近 12 个（`ledgerSegmentsToDelete` 是纯函数，单测直接喂 15 个文件名断言删前 3 个）。
- 读侧统一走 `saleLedgerRows(maxBytes = 8 MB)`：从最新文件往旧读，读到字节预算为止，按 `at` 排序后返回。`saleLedger` / `saleReport` / `saleExport` / `saleStatement` 全部改用它——以前三处各自 `readFileSync` 整文件，轮转后就会只看到当前段。
- 读侧有预算的理由：面板每 5 秒拉一次日报，若每次把 96 MB 段全读进来，卖家的浏览器会被自己的账本拖死。
- `saleStatement {id}` 返回 Markdown 对账单：余额、累计充值（笔数）、累计消耗（次数 + tokens）、首末调用时间、周期/日额度、最近 20 笔收款、最近 10 次调用。消耗是拿流水现算的，不是另存计数器——两个地方各记一份必然漂移。
- 对账单里的时间戳直接 `slice(0,19).replace('T',' ')`，不做时区转换：账本里存的是 UTC ISO，卖家看得懂，转换成「本地」反而在跨时区客户那里更难核对。
- 陷阱：`rotateLedger` 必须自己 try/catch 整个块——文件被别的进程占住（Windows）或磁盘满时，轮转失败不能让那笔已经收钱的调用丢掉流水。

### 限速与价格要对客户可见

- 429 只回一句话是没法自动化的：客户端只能瞎等。现在 `saleAuthorize` 会带 `rate {limit, remaining, resetMs}` 出来，handler 用 `saleRateHeaders` 写 `x-ratelimit-limit/remaining/reset`，429 另写 `retry-after`。
- `resetMs` 用「窗口里最早那次调用 + 60 s − now」算，不是固定 60——固定值会让每个客户端在同一秒集体重试。
- 软鉴权（`/v1/me`、`GET /v1/models`）不消耗配额也不判余额：否则「先 list 再 chat」的 SDK 每轮多打一次，rpm=2 的客户永远调不通自己的模型。这个 bug 是在 e2e 里被 `MODELS undefined` 抓到的。
- 每个模型条目带 `input_credits_per_m` / `output_credits_per_m`，`/v1/me` 的 `pricing` 是该密钥的价、`pricing_default` 是全局价。客户据此算成本，不会拿店铺默认价去质疑账单。
- 陷阱：`saleRateHeaders` 必须在 `writeHead` 之前调；Node 的 `writeHead(status, headers)` 会合并此前 `setHeader` 的值，但 `writeHead` 里同名的会覆盖。

### 客户自助对账单：`GET /v1/statement` 与 `/account` 按钮

- 对账单生成抽成 `saleStatementFor(state, entry)`，面板 op `saleStatement` 与客户路由 `GET /v1/statement` 共用。两份文本必须逐字相同（e2e 断言 `panel.statement === text`）——各写一份必然漂移。
- `/v1/statement` 返回 `text/markdown`，浏览器直接可读，客户可以存成 .md 贴给财务。
- 它必须是软鉴权：和 `/v1/me` 一样不判余额。余额扣成负数时客户仍然拿得到 402 的原因说明，否则「调不通 + 看不到账单」就成了死锁（实测 `WORKS_WHEN_BROKE 200`，改之前是 402）。
- `/account` 页面加「对账单」按钮：同域 `fetch('/v1/statement')`，结果塞进 `<pre>`，并对 `& < >` 做转义——Markdown 里出现标签也不至于变成 HTML。
- 单测没覆盖这一段（需要真实 HTTP），用 `statement-self.mjs` 走真实 sale 端口的 e2e：`SELF_STATEMENT 200 text/markdown` / `SAME_AS_PANEL true` / `NO_KEY 401` / `ACCOUNT_PAGE true` / `WORKS_WHEN_BROKE 200`。

### 备份：一个 JSON 带走整家店

- `saleBackup` 把 `keys`（含 `hash` 不含明文）、`topups`、`pricing`、`trial`、`ledger` 一起序列化返回；面板「备份全部数据」用 Blob 下载 `dsh-local-models-backup-YYYY-MM-DD.json`。
- 只导哈希：备份能被还原出访问权的前提是清点里本来就没有可用密钥。e2e 断言 `NO_PLAINTEXT_KEY true`（JSON 里搜不到刚签发的 `sk-…`）。
- 流水受 `saleLedgerRows` 的 8 MB 预算限制，备份的是最近约 4 万条；要完整历史就拿走 `sale-ledger*.jsonl` 原件。文档里写清楚，别让人以为备份等于全量。
- 没有「一键还原」：写回 `models.json` 会覆盖正在跑的密钥状态，宁可让卖家手动挑字段，也不给一个误点就清零余额的按钮。
- 实测 `backup-e2e.mjs`：`BACKUP true … keys=1 ledger=1 bytes=1558`、`KEY sk-iGiIvz9 64 9.999951 1`、`TOPUPS 1 支付宝 0.6 元 6`、`LEDGER_ROW` 字段齐全。

### 并发上限：别让一个客户堵住所有人

- 密钥字段 `concurrency`（0/未设 = 不限）。`saleConcurrencyBlocked(inflight, limit)` 是导出的纯函数，单测 4 条。
- 判定在 `saleAuthorize` 里、rpm 之后、额度与余额之前：拒绝成本为零，且比余额检查更早短路。返回 429 `too_many_inflight` + `retry-after: 5`。
- 槽位在 `saleHandler` 里 `res.on('close')` 释放——正常结束和中途挂断都会触发，所以不会漏记；不能在结算路径里减，挂断时结算可能被跳过。
- `saleView` 暴露 `concurrency` 与实时 `inflight`，`/v1/me` 同样返回；面板密钥行显示「并发 1/1」或在途数，看到 429 时不用翻日志。
- 实测 `concurrency-e2e.mjs`（fake-slow-server 每个请求 1200ms）：`PARALLEL 200 429 too_many_inflight`、`AFTER_RELEASE 200`、`AFTER_ABORT 200`（挂断后槽位回到 0）、`ME 1 0 1`。

### 落地页：客户看完就能动手

- `GET /` 返回 `saleLanding(state)`：Base URL、curl 示例、在售模型表（新增「输入 / 输出 积分每百万 token」列）、余额与自助服务（`/v1/me`、`/v1/statement`、`/account` 链接）、服务说明、错误码表。
- 服务说明点明三件客户一定会踩到的事：模型串行只服务一个请求、密钥可能有并发上限（429 `too_many_inflight` + `retry-after`）、中途挂断不计费。
- 错误码表覆盖 401/402/403/404/413/429/504 全部 code，客户据此能自己判断「是没钱、被限流，还是模型没起」。
- 实测 `landing-e2e.mjs`：`LANDING +服务说明 +错误码 +too_many_inflight +x-lain42-credits +断开连接不计费 +/account +输入 / 输出`、`PRICE_CELL true`、`ACCOUNT true true`。
- 预览图：工作区 `lyco开发/landing-preview.png`（ego-browser 全页截图）。

### `/health`：反代能探活，但探不到秘密

- `GET /health` 与 `/v1/health` 在授权之前处理，免密钥：反代的健康检查不会带 Authorization。
- 返回 `ok`（代理活着）、`status`（`ok` / `degraded`，取决于有没有模型在跑）、`models.total` / `models.ready`、实时 `inflight`、`uptime_seconds`。
- 刻意不返回密钥数、余额、模型路径——探活接口通常被反代日志记下来，往里塞业务数据等于自己泄密。e2e 断言 `NO_SECRETS`：响应体里搜不到密钥片段与模型自己的 apiKey。
- 没有模型在跑时仍返回 200 + `degraded`：否则反代会把整站摘掉，客户只看到 502，分不清是代理挂了还是模型没起。
- 实测 `health-e2e.mjs`：`HEALTH_NO_MODEL true degraded 0` → `HEALTH_READY 200 ok 1 1` → `INFLIGHT_VISIBLE 1`（请求在途时可见）→ `AFTER 0 number`（结束后归零）。

### 诊断报告：让「我这跑不起来」变成可复现的工单

1. `diagnose` op 一次返回 `report`（Markdown 文本）+ `models` / `hardware` / `logs` 结构化字段，面板只负责展示与复制，不再二次拼装。
2. 日志用 `tailLog(file, lines=60, maxBytes=256KB)` 读尾部：先按字节截断再按行切，否则一个跑了一周的模型会把整天日志塞进粘贴框。字节与行数两个上限都要，行数保证可读、字节保证体积。
3. 报告刻意不含密钥明文：模型的 `apiKey` 只以 `hasKey: true/false` 出现；售卖代理只报端口与密钥数量。诊断报告天然会被贴到公开 issue，这一条是硬约束。
4. `llama-server` 一栏打印**解析后**的路径而不是配置值：`serverExe` 为空时二进制可能来自 `$LLAMA_SERVER`、`<模型目录>/bin` 或 PATH，用户看到空字符串会以为没装。
5. 每个模型带 `launchFailures` / `providerIssues` 两条原因，正是面板卡片上那两行红字的来源——报告与界面同一份状态，不会出现「面板说 A、日志说 B」。

### 诊断的「下一步」：按状态给一条，不写通用 FAQ

1. `diagnoseNextSteps({platform, serverExeFound, hardware, models, provider})` 是纯函数，输入就是报告里那些字段，输出是建议数组——面板、报告、测试三处共用同一份措辞。
2. 平台差异只放在真正有差异的地方：Windows 的「没有 PowerShell 就手动解压 zip」和 Linux 的「`ldd` 看缺库」互斥出现；macOS 上不提示切 `cuda`（统一内存没有独显可切）。
3. 单模型停着写「唯一的模型正停着」，多模型才写「N 个模型都停着」——「有 1 个模型都停着」这种文案会让用户以为面板数错了。
4. 全都正常时只输出一行「没有发现明显问题」：一屏臆测的建议比没有建议更消耗信任。
5. 报告可下载为 `.md`（浏览器端 Blob，不经过宿主），因为粘贴板会被聊天工具折行、被工单系统转义。
6. `tailLog` 现在只读文件末尾 `maxBytes`（`handle.read` + offset），不再把整份日志读进内存：一个跑了整周的 `server-*.log` 可能是几百 MB。窗口起点落在行中间时丢掉第一段残行，否则报告里会出现半行日志和半个 UTF-8 字符。

### 按需启动：冷模型也能接客，但不抢显卡

- 售卖链路上「模型没跑」是常态而不是异常：卖家不可能一直坐在面板前点启动。`salePick` 从同步改成 `async`，命中冷模型时 `await start(state, id)`（等 `/health` 就绪），再转发这一次调用；调用方 `req.on('end')` 相应改成 `async`。
- `saleStarts` 是 `Map<modelId, Promise>`：两个客户同时点同一个冷模型时只加载一次，第二个请求等同一个 Promise 而不是把第二个 llama-server 挤到同一个端口上。
- 显卡被占时**拒绝**而不是抢占：`start()` 为了让用户拿到想用的模型会 kill 掉在跑的模型，那是「人点按钮」的语义。放到售卖链路上等于陌生人的请求掐断另一个人正在读的流，所以 `running.size > 0` 直接 `503 gpu_busy`。
- 区分三个「不给你用」：`404 model_not_found`（没登记）、`503 no_model_running`（登记了但停着，文案带「或开启按需启动」）、`503 gpu_busy`（别人在用显卡）。客户据此知道该改名、该等、还是该找卖家。
- 默认关闭（`saleAutoStart: false`）：冷启动要读几 GB 权重，卖家可能有意让 GPU 空着。面板「售卖」标签一行开关，`saleAutoStartSet` 落 `state.saleAutoStart`，state 值压过 `cfg.saleAutoStart`。
- 上游 401 不再透传：llama-server 只接受插件持有的密钥，透传等于告诉客户「你的密钥错了」。改为 `502 upstream_auth` +「卖家侧配置问题」。
- 验证：`autostart-e2e.mjs`（假上游）→ `COLD_OFF 503 no_model_running` → 开 → `COLD_STARTED 200`、`RUNNING_AFTER ["m_a"]` → 再点第二个冷模型 `GPU_BUSY 503 gpu_busy` → 拼错名字 `UNKNOWN 404`；`node --test test/` 54 条仍全绿。
### 余额耗尽时，那句话由卖家写

- 402 的 `message` 是客户唯一会读的收款说明，硬编码「请联系管理员」等于把客户晾在原地。导出纯函数 `saleBrokeHint(balance, topupNote)` 负责这句话，`saleTopupSet` 落 `state.saleTopupNote`，`topupNoteOf(state)` 让 state 值压过 `cfg.saleTopupNote`。
- 同一句话复用四处：402 body、`/v1/me.topup_note`、`/account` 顶部段落（HTML 转义 & < >）、面板的接入说明末行。文案只存一份，所以不会出现「页面上写了微信、接口还让你联系管理员」。
- 留空不是错误：`saleBrokeHint` 退回「请联系卖家充值后重试」，新装的人不填也能用。
- `test/sale-topup.test.mjs` 4 条锁住格式化（0、负数、带说明、空白说明）；`topup-note-e2e.mjs` 走真网关：设说明 → `/v1/me` 回显 → 打穿余额 → 402 带「充值方式」→ `/account` 有同一句 → 清空后回到通用文案。
### 下载失败要说清是哪个镜像、为什么

1. `job.attempts` 按顺序记下每个失败的镜像与它的错误（`{url, error}`），`job.lastUrl` 指向最后失败的那个——面板的「镜像尝试：host → 原因」直接来自这里，不是重新猜一遍。
2. 重试用 `rotateMirrors(urls, start)`（已导出、有单测）：`start` 是「已经试过几个」，所以点「换个镜像重试」会跳过刚失败的那个，`.part` 不动、断点续传继续。
3. 磁盘先检查再下载：`diskFreeBytes`（`statfs` + `bavail × bsize`）与 `enoughDisk(free, need)` 要求 10% 余量。不留余量会在 99% 处 ENOSPC，读起来像网络故障，实际是磁盘。`statfs` 失败时返回 `Infinity`——探测失败不该拦住下载。
4. 只显示最后三次尝试：四个镜像都 403 时列表会淹掉错误本身，而人真正需要的是「最后一个说了什么」。
5. 错误文案保留原始状态（`HTTP 403` / `体积不符：期望 X，实得 Y`），不做「网络异常」这类翻译——403 和 502 的处理方式不同。

### 模型白名单支持通配符

- 卖家想的和代码做的不是一回事：面板写着「可用模型」，早期实现是 `names.includes(pattern)`，于是 `local/*` 和 `*` 都匹配不到任何东西——一把本意「只能调本地模型」的密钥，实际什么都调不了。
- `saleModelMatch(patterns, names)`（`index.js`，已导出）先处理无通配符的字面量（走 `includes`，零正则开销），再把 `*` 编译成 `^...$` 正则，非通配字符全部转义（`local/m_(x)` 这类名字不会被当成正则）。
- 空数组 = 全部，保持兼容；`*` 是显式的「全部」，两者等价但语义不同：前者是没限制，后者是卖家写下的意图。
- `/v1/models` 与 `403 model_not_allowed` 用的是同一个匹配函数，所以客户看到的清单与真正能调的集合永远一致。
- 面板密钥行末尾显示 `· 仅 local/m_a, local/m_*`，卖家一眼看出这把钥匙能开哪几扇门。

### 启动时的修复绝不能整份写回

- 症状：刚开售卖、新建密钥，几秒后（或重启客户端后）密钥和充值记录凭空消失，客户全部 `401 invalid_key`。
- 原因：`ctx.effect` 的启动修复先把 `models.json` 读进快照，再 `await readGguf`、`await registerProvider`（每个模型 1–2 秒），最后把**那份旧快照**整份写回。这段时间里新建的密钥、充值、对外地址都在快照之外，被下一次 `save` 抹掉。同一模式的 `reclaimOrphans(state)` 也一样。
- 修法：`mergeModelRepairs(fresh, computed)`（已导出）只把「算出来的 port / launch」合并进**当前**文件，其余字段原样保留；`reclaimOrphans` 先记下要清 `runtime` 的模型 id，最后重新 `load()` 再删。
- 判断标准很简单：任何跨越 `await` 的写操作，写回前必须重新读盘；快照只用来算，不用来覆盖。
- 单测 `test/merge-repairs.test.mjs` 4 条钉住：新增字段保留、缺端口补上、已有端口不被旧值覆盖、期间删掉的模型不会被复活。
### 备份的另一半：把钥匙还回去

- 只有导出没有导入的备份是一张照片：出了事能看不能救。`saleRestore { json }` 让卖家把那份 JSON 贴回去，`saleKeys` 立刻复活，客户手里的 `sk-…` 不用重新发——恢复的是 sha256 哈希，明文从没进过备份。
- `mergeRestoredKeys(current, backup)`（已导出，纯函数）：同哈希以**当前文件**为准，因为余额、次数、花费在导出之后又变了；缺字段（`rpm`/`models`/`credits`）补成 `0`/`[]`/`null`，不是 `undefined`——否则下一次比较会踩 `models.includes`。
- 只恢复该恢复的：密钥、收款记录（按 `at|keyId|credits|balance` 去重）、价格、试用配置。**不动** `models`（在跑的运行时状态会被覆盖）、**不动** `saleTrials`（领过试用的人不该因为恢复而再领一次）。
- 导入前校验：不是 JSON、没有 `keys` 数组、`keys` 超过 5000 条、条目没有合法 64 位十六进制哈希——四种都直接拒绝，而不是「尽力而为地导入一半」。
- 面板「导入备份」是 textarea 粘贴而不是文件选择：面板拿不到本机文件，而且粘进来先看一眼再点导入，比点错一个按钮安全。
### 月卡：密钥有到期时间，余额不会因为到期被清

- 密钥字段 `expiresAt` 是**时间戳**而不是「剩余天数」：插件重启、笔记本睡眠、系统时区变化都不该改变一个已经卖出去的租期。`saleExpired(entry, now)` 与 `saleDaysLeft(entry, now)` 是导出的纯函数，面板、网关、测试共用同一套判断。
- 判定顺序：到期检查放在 rpm 窗口、日额度、周期额度、余额**之前**。过期密钥不能消耗一次配额、不能重置日计数、不能动钱——否则「过期了但还扣了一次」比报错更难解释。
- 软调用（`/v1/me`、`/v1/models`、`/v1/statement`）**仍然放行**：客户被 403 之后最需要的正是「看一眼我余额还有多少、什么时候到期」，把账单也锁上只会变成死锁。
- 到期**不清余额**：`403 key_expired` 只是拒绝调用，`credits` 原样保留。续期（`saleKeyExpire {id, days}`）立刻可用，卖月卡不用退款再收一次。`days: 0` 表示改回永久。
- 试用券也带租期：`saleTrialDays` 默认 7 天，`/v1/trial` 的 offer 与发放结果都带 `days` / `expires_at`。免费额度和免费时间一起用完，比只限额度更像真实试用。
- 测试里不睡 30 天：把 `saleKeys[0].expiresAt` 改到昨天再写回 `models.json` 就能看到真实过期路径（插件每次请求都重新 `load()`）。
### 「该联系谁」：把流水变成一句话

- 卖家的真问题不是没有数据，而是每天早上不知道**先看谁**。`saleFollowUps({ keys, rows, now, soonDays = 3, idleDays = 14, lowCredits = 0.5 })` 把密钥表与流水折成一张短清单，按 `FOLLOW_UP_ORDER`（`broke` → `expired` → `quota_done` → `expiring` → `low_credits` → `idle` → `never_used`）排序：钱已经没了的最急，期限过了的其次，沉默的客户最容易赢回来。
- **每把密钥只报一个原因**：同时「余额低 + 快到期」的客户，先说哪个才不啰嗦？先说到期——余额可以下次充值补，到期就调不通了。多原因会让清单变成第二个流水表，那就白做了。
- 流水里的 `at` 是 ISO 字符串（历史上有过手写的 epoch），解析顺序 `Date.parse(row.at) || Number(row.at) || 0`；只取每把密钥的**最后一次**调用判断沉默，不是算总量——一个月调用一万次然后停两周，和一直没调用，处理方式不一样。
- `never_used` 有「建好一天就催」的坑：要求 `createdAt` 也超过 `idleDays`，否则新建密钥会立刻出现在清单上。
- 文案由宿主生成（`saleFollowUpText`），面板只负责复制：一句话里必须带**余额数字**和**天数**，因为客户看到的第一反应是「我还有多少 / 我还能用几天」。`undefined` 出现在催费话术里比不催更糟，测试专门断言这一点。
- 面板只显示前 8 条：清单的用途是「今天联系几个」，不是「导出全部」——要全量有流水 CSV。
### `/buy`：没有支付网关，也能让陌生人自己下单

- 接微信/支付宝商户号意味着营业执照、回调验签、退款流程，一条龙都不属于「本机能跑模型」的问题。所以这里不做支付：客户选套餐、拿到**订单号**和一句付款说明，转账后卖家在面板点「确认收款」，密钥才被铸造出来。确认这一步是人做的，代码不假装验证过钱。
- **套餐是白名单**：`salePlanOf(plans, credits)` 只认卖家公布过的档位，客户传 `credits: 999999` 拿不到便宜价。`salePlanList` 在写入时就把 `credits<=0`、`yuan<=0`、非数字和超过 100 万的档位丢掉，脏数据进不了配置文件。
- **订单号要能念出来**：`ORD` + 时间 base36 + 4 位随机，20 字符以内，微信里可以照着念。
- **密钥只出现一次**：确认收款时把明文存进订单，客户第一次查询 `/v1/buy` 取走，随即把 `keyPlain` 抹掉（`saleOrderTake`）。同一订单再查只会得到「已经显示过了」——否则一份 `models.json` 备份就是所有人的钱包。
- **邮箱只留提示**：订单存 `emailKey`（sha256）用于核对，另存 `wa***@example.com` 供卖家辨认；订单文件泄漏不该等于邮件列表泄漏。
- 未付款订单最多 3 个，防止有人刷单把订单表撑爆；`SALE_ORDER_MAX = 200` 只保留最近 200 张。
- 确认收款同时写一条 `saleTopups`（`订单 ORD… · 1 元`），收款记录和流水是同一份事实，不用二次录入。
### 未付款的订单是最值得追的客户

- 买单的人和买完的人在同一张密钥表里看不出区别。`saleOrderNudges({ orders, now, staleHours = 24 })` 把 `pending` 且超过 24 小时的订单单独拎出来，排进「该联系谁」的最前面（`FOLLOW_UP_ORDER` 新增 `order_stale` 打头）：这个人已经选好套餐、留了邮箱，只是没转账，比任何「沉默客户」都更接近成交。
- **付过款的订单不进催单**：确认收款那一步已经把它变成一把密钥，密钥自然会出现在同一个清单里。同一个客户出现两次会让卖家重复骚扰。
- **取消/已付都要排除**，只按 `status === 'pending'` 判；`at` 解析走 `Date.parse(order.at) || Number(order.at) || 0`，拿不到时间的订单宁可不催。
- 排序按**等得最久优先**（`lastAt` 升序），不是按金额——先联系那个已经等了四天的人，他还在。
- 文案是「订单号 + 积分/元 + 已创建几小时」，不提「催款」两个字：客户多半只是忙忘了，一句话提醒比施压有效。
- 面板上这类行只有「复制催单」和「取消订单」两个按钮，没有「续 30 天」——续期对一张没付钱的订单没有意义。
### 早报：一句话回答「今天要处理什么」

- 面板有五个区块，早上真正要看的是四行字。`saleBrief({ rows, keys, orders, now })` 把当日调用量、待确认订单、要联系的人、当日花费最高的客户折成一段文本，面板顶部一行 + 「复制简报」。
- **只算今天**：按本地日历日切桶（`dayOf` 用 `getFullYear/getMonth/getDate`，不是 UTC），昨天的流水不会把今天的数字吹大。
- **安静的日子也要成句**：没有调用时输出「今天还没有调用 / 没有待确认的订单，也没有要联系的客户」，而不是只剩一个标题——空报告最容易被误读成功能坏了。
- **原因是中文，不是枚举值**：`BRIEF_REASONS` 把 `broke` / `order_stale` 映射成「余额用完」「下单未付款」，因为这段话是给人看、甚至直接转发给合伙人的。
- 只报**一个**当日花费最高的客户：简报的用途是提醒，不是排行榜；要排名去流水。
- `saleBrief` 是纯函数并已导出：rows/keys/orders 由调用方给，测试不需要起服务、不需要磁盘。
### `/try`：让客户先看见它说话，再谈接入

- 拿到密钥的人第一步不是读文档，是**想看到回答**。`/try` 就是一个粘贴框：密钥、模型、一句话，回车后显示正文、这次扣了多少积分、还剩多少。
- **页面不新增任何后端路径**：它用同一把密钥打真实 `/v1/chat/completions`，计费头 `x-lain42-credits` / `x-lain42-balance` 直接读。这样页面永远不可能和 API 说两套话——页面能跑通，客户拿去接 SDK 就能跑通。
- 新写一个 `/v1/try` 会引出第二套鉴权、第二套计费、第二份误差；同源调用把这三件事都省掉。
- 密钥只存在 DOM 里：不写 localStorage、不进 URL、页面 HTML 里不含任何密钥（e2e 断言 `NO_SECRET_IN_PAGE`）。
- 模型列表由宿主渲染（`local/<id> · 名称`），停着的模型会标「已停止」但不禁用——配合「按需启动」，客户点一下也能跑起来，跑不动会看到真实的 503。
- 失败时把服务端的 `code` 原样显示（`invalid_key` / `402 insufficient_credits` / `429 rate_limited`），因为客户第一反应是「我密钥贴错了？」而不是「服务坏了」。
### 换密钥：把「撤销 + 重建」压成一次操作

- 密钥泄漏时，客户的真实成本不是钱，是**重新配置所有客户端**。删掉重建会换 id、断流水、丢余额、丢额度，客户还得挨个改 SDK。
- `saleRotateEntry(entry, raw, digest, at)` 只换 `hash` 与 `prefix`（外加 `rotatedAt`），`id` 不动，于是余额、`spent`、`requests`、流水、对账单、到期时间全部原地保留——对账时看到的还是同一个客户。
- 两个入口用同一套逻辑：客户自助 `POST /v1/rotate`（带旧密钥，`soft` 鉴权，**余额为负也能换**——调不通的人更需要新密钥），卖家代换 `saleKeyRotate { id }`（面板「换一把」）。
- 明文只出现一次：路由返回 `key`，面板塞进「新密钥（只显示这一次）」那一行；库里永远只有哈希。
- 老密钥当场失效（e2e：换完再拿旧密钥 `/v1/me` 得 `401 invalid_key`），这是 rotation 唯一的目的，不能留缓冲期。
- `/account` 页也放了按钮并带一次 `confirm`：客户在浏览器里就能自救，不必等卖家上线。
### 全店排队上限：给一张显卡一个天花板

- 按密钥的并发只挡住「一个客户开一个客户端猛灌」。一个客户开五把密钥，就是五个并发——per-key 的闸门对它完全无效。`saleMaxInflight` 是**店级**天花板，与密钥无关。
- 到顶时回 `503 queue_full` + `retry-after: 3`，而不是让请求排进 llama-server 的队列里等 300 秒然后 504。503 会让 OpenAI SDK 稍后重试，504 会被当成网关自己坏了；更重要的是，排队中的请求占着连接、用户以为在等，其实永远不会成功。
- **从 state 读，不从 cfg 读**：卖家在面板改数字不需要重启客户端，也不丢正在跑的请求。代价是每个售卖请求多读一次 `models.json`（几 KB），相对一次几秒的推理可以忽略。
- `saleQueueFull(inflight, limit)` 是纯函数并导出：`limit <= 0` 一律视为不限，非数字同样。0 是「不限」而不是「零并发」——默认值必须是「不拦」，否则升级插件后所有人都被挡住。
- 判定顺序是「鉴权 → 额度/余额 → 队列」：一个余额为零的客户应该看到 402，而不是排队的 503，否则他会以为是服务满了而不是自己没充钱。
- `/v1/me` 与面板都暴露 `queue_max` / `queue_live`，客户能看到自己在排什么队。
### 跨域：默认关，开了只给点名的站点

- 原来的售卖端口对所有站点回 `access-control-allow-origin: *`。端口一挂到公网，任何网页都能拿着「泄漏出去的一把密钥」在访客浏览器里扣钱；`*` 还让浏览器读不到计费头（`expose-headers` 没设），客户连「这次花了多少」都拿不到。
- 现在默认空清单 = 不做跨域：请求照常处理，但浏览器不会把响应交给页面。卖家点名来源后按请求的 `Origin` 原样回显，并加 `vary: origin`（CDN/反代缓存才不会把一个来源的响应发给另一个）。
- `*.example.com` 同时匹配 `example.com` 本身：买了一个域的人不该为主域再写一条。规则是后缀匹配（`host.endsWith('.example.com')` 或 `host === 'example.com'`），所以 `example.com.evil.net` 不会命中。
- 端口不同就是不同来源：`https://app.example.com` 匹配不到 `https://app.example.com:8443`，这是浏览器语义，不做放宽。
- 预检 `OPTIONS` 在鉴权之前处理：浏览器不会在预检里带 `Authorization`，放后面必然 401，跨域就永远调不通。没带 `Origin` 的 `OPTIONS` 仍回 204（健康检查工具会这么打）。
- 不在清单里的来源，预检报 `403 cors_origin` 并说明是哪个来源——让客户知道该找卖家加白，而不是怀疑密钥。
- `expose-headers` 显式列出计费与限速头：不写的话浏览器只暴露 6 个简单响应头，客户在 JS 里读不到自己花了多少。
### 打包：`files` 名单漏一次，用户就少一个功能

- 插件的分发形态是 tarball（`npm pack` 或本地 link）。npm 只打 `package.json` 的 `files` 里点名的东西，其余静默丢弃——`install.sh` 与 `tools/` 就这样从 0.1.0 的包里消失过：用户拿到压缩包，却没有一键安装脚本。
- 所以 `files` 里显式列出 `install.sh` 与 `tools`，并且加了一个 `tools/check-pack.mjs`：它跑 `npm pack --dry-run --json` 拿真实清单，缺任何必需文件就退出 1。`npm run check:pack` 可用，`test/pack.test.mjs` 也用它。
- 反向清单同样重要：`.gguf`、`.log`、`sale-home-*`、`cordis.patch.yml.bak-*` 一律不许进包。模型权重几个 GB，混进去一次就再也没人愿意发版。
- `npm pack --dry-run --json` 的形状随 npm 版本变化（数组 vs 以包名为键的对象），解析两种都要兼容，否则自查脚本会在别人的机器上假绿。
- 实测：解开 0.2.0 的 tarball，`bash install.sh --profile <沙箱 profile> --server-exe <runtime> --skip-deps -y` 写出依赖与配置块（yaml 校验通过），再用包里的 `index.js` 跑 `apply()`：`status ok / serverExeFound true`、`add` 拿到 8204 端口且 `canStart true`、市场 23 条。
### SSE 心跳：别让反代把「模型在思考」当成死连接

- 症状：客户在前端看到 `ERR_CONNECTION_RESET`，而插件日志里那次调用还在跑、还在扣费。原因是反代的空闲超时远小于本机小模型的首 token 时间。
- 做法：流式分支 `writeHead` 之后起一个 `setInterval`，写 `: keep-alive` 帧；`settleOnce()` 里 `stopBeat()`，并 `unref()` 保证不拖住进程退出。
- 为什么是注释帧：SSE 规范里以 `:` 开头的行是注释，任何解析器都跳过；用一个空 `data:` 反而会污染客户端的 token 流。
- 只对 `text/event-stream` 生效；缓冲（非流式）分支本来就会等完整响应，心跳没有意义，也不该在计费头前后插字节。
- 心跳不进 `captured`，所以 usage 解析与「按字符估算」两条计价路径都不受影响（实测 7/5 token 与关闭心跳时一致）。
- 默认 15000ms，`saleHeartbeatMs: 0` 关闭；配置在 `DEFAULTS` 与 `cordis.patch.yml` 两处都写明。
- 实测（工作区 `beat-e2e.mjs` + `fake-late-stream.mjs` / `fake-late-server.sh`，上游 1200ms 后才有第一个 chunk）：心跳 250ms → `BEATS 4 first_at 257 last_at 1011`、`FIRST_DATA_AT 1219`、`BILLED 7 5 1`；心跳 0 → `BEATS 0 FIRST_DATA_AT 1218`、`BILLED 7 5 1`。

### 最近 60 秒：只看被计费的调用

- 需求来源：「现在有没有人在用」不能靠翻台账回答——台账是事后账本，一秒一次的行情要看另一个东西。
- 实现：`saleLive` Map（秒 → `{calls, credits}`）在 `saleCharge` 里累加，写入超过 600 个桶时按 300 秒窗口裁剪，所以它不随 uptime 增长。
- 只统计**成功计费**的调用：报错、限流、余额不足都不是流量，混进来会让卖家误以为有人在用。
- 纯函数 `saleLiveSeries(buckets, now, seconds)` 负责补零与排序（过去 → 现在），`seconds` 夹在 1..600；传 0 表示「用默认的 60 秒」，不是「一个桶」。
- 面板一秒轮询一次 `saleLive`，用现成的 `sparkline()` 画次数；峰值与在途各取一个数，避免一张图两种量纲。
- 实测（工作区 `live-e2e.mjs` + `fake-llama-server.sh`）：安静时 `QUIET peak 0 sum 0 len 60 inflight 0`；两次调用后 `HOT peak 2 sum 2 last_calls 2 credits 0.000098`、`OLDEST_FIRST true`。
- 单测 `test/sale-live.test.mjs` 4 条（补零、空 map 不崩、秒数夹取、窗外桶被忽略）。

### 自检：走一遍客户的路，然后把痕迹擦掉

- 卖家的第一个问题是「是不是我这边坏了」，而配置面板回答不了它——只有一次真的 HTTP 请求能回答。所以 `saleSmoke` 用临时密钥（1 积分、rpm 不限、只允许这一个模型）打本机售卖端口，走鉴权 → 转发 → 计费 → 台账全链路。
- 临时密钥用完即删：`saleKeys(state).filter(...)` 后 `save`，余额随密钥一起消失，不会在客户列表里留垃圾。
- 成功与否看 `steps.every(ok)`；每一步都带 detail（HTTP 码、耗时、首字节、心跳次数、扣费金额、token 数），红了直接指出是哪一层。
- 必须用**流式**请求：非流式的账单在响应头里，测不到心跳与 SSE 转发；流式才覆盖「边收边发 + 末尾结算」这条真实路径。
- 已知取舍：台账里会留一行 `自检（可删）` 并把那零点几个积分算进当日累计。抹掉它就得改台账语义（流水是审计证据，不能事后删），所以只在文案上说明。
- 实测（工作区 `smoke-e2e.mjs` + `fake-llama-server.sh`）：`OFF_SMOKE ["售卖端口"]`、`NO_MODEL false ["true:售卖端口","false:模型在跑"]`、`SMOKE true credits 0.000049` 七步全绿、`TEMP_KEY_REMOVED true 0 0`、`LEDGER_LABEL 自检（可删） 5 7`。

### 启动失败：把三千行日志翻成一句话

- 用户的 llama-server 可能来自任何地方：自己编译的旧版、发行版仓库里的半旧版、面板下载的内置版。旧版遇到 `--reasoning` 这类新参数会直接 `unknown argument` 退出，而插件原来只回一句「exit code 1，详见日志」。
- 新导出 `explainServerLog(text)`：按模式识别五类失败（参数不认 / 端口被占 / GPU 后端 / 内存 / 模型文件），返回 `{code, hint}`；认不出来就返回空，**不猜**。
- `start()` 在失败分支读 `tailLog(logPath, 40)`，把 `hint`、`reason`、`logTail`（最后 1200 字符）一起返回；面板把 hint 接在原始错误后面显示。
- 为什么是「附加」而不是「替换」：hint 是猜测，原始错误与日志路径是证据；用户把面板文字贴进 issue 时，两者都要在场。
- 实测（工作区 `hint-e2e.mjs` + `fake-old-server.sh`，后者只打 `error: unknown argument: --reasoning` 然后 exit 1）：`OK false`、`REASON args`、`HINT 这个 llama-server 不认识插件给的参数（多半是版本太旧）…`、`LOGTAIL_HAS_FLAG true`。
- 单测 `test/server-log.test.mjs` 7 条（五类 + 未知不猜 + 空输入不崩）。

### 英文用户：面板先翻「骨架」，正文慢慢来

- 插件原来只有中文，而宿主给客户端插件暴露 `ctx.locale.register(namespace, { zh, en })` 与 `ctx.locale.bind(namespace)`，一直没用上。
- 本轮只翻「骨架」：面板名、四个标签、五类启动失败提示。正文（空状态、错误、表单标签）留到后面按块搬 —— 一次全搬的 diff 没人能审。
- `t()` 的初值是恒等函数，返回调用点的中文原文；`apply()` 里检测到 `ctx.locale` 才注册并重新绑定。所以旧宿主、单测、SSR 冒烟都不需要伪造 locale 服务。
- 启动失败按宿主返回的机器可读 `reason` 选英文句子，后面仍拼上 llama-server 的原始报错：翻译是给用户看的，原文是给 issue 用的。
- 插槽注册的 `label` 在 `apply()` 时求值，所以语言切换要等下一次 `apply()`（宿主换语言会重载客户端插件）；面板内的按钮则在每次渲染时读 `t`，立即生效。
- 实测 `test/locale.test.mjs`：在沙箱里 `new Function('window', code)` 跑 `client.js`，假 `ctx` 捕获 `locale.register` 与 `slots.register` 的参数 —— zh/en 键集合一致、英文值不含 CJK、label 跟随语言、无服务时回落中文。
### 模型崩了：有上限的自动重启

- 触发条件只有一个：子进程在插件**没有主动杀**它的前提下退出（`proc.dshStop` 为假）。`stop()` 与「启动后等不到 /health」两条路径都会先打这个标记，所以用户的停止不会被偷偷撤销，坏二进制也不会被当成崩溃重试。
- 计数在 `restartLog`（内存 Map，`{count, first}`），判定是纯函数 `restartPlan(entry, max, now, windowMs=600000)`：窗口过期视为新事故，否则第 n 次延迟 `2000 × n`（2s / 4s / 6s）。用递增延迟而不是固定 2 秒，是为了让「驱动刚重置」和「这个量化根本载入不了」表现不同。
- **只有人发起的启动才清零计数**。第一版在 `/health` 通过后无条件 `restartLog.delete(id)`，结果一个载入 1.5 秒就死的模型永远停在「第 1 次」，无限重启——e2e 的 `LAST_RESTART attempt` 停在 1 而不是爬到 3 才发现。现在 `start(fresh, id, { fromRestart: true })` 带标记，supervisor 的调用保留计数，人的调用清零。
- 退出回调顺手清掉 `model.runtime` 并落盘：记录比进程活得久，不清的话面板会一直显示一个已经死掉的 endpoint，客户也在 `/v1/models` 看到 `ready:true`。
- 放弃时写 `state.restartStopped = { id, at, attempts }`，面板显示「已连续失败 N 次，停止重试」；手动启动成功后这行自动消失。
- 面板开关是 `autoRestartSet`，落 `state.autoRestart`；关闭时不重启也不保留 `lastRestart`，免得下次打开看到一条历史记录以为刚崩过。
- 实测（工作区 `restart-e2e.mjs` + `fake-crashy.mjs`：`/health` 200 后 1.5s 自杀）：`LAST_RESTART attempt 3 delay 6000` → `GAVE_UP attempts 3` → `RUNNING_END []`；关掉开关后再崩 `NO_RESTART_WHEN_OFF true`；手动停止 `STOP_NO_RESTART true []`。单测 `test/restart-plan.test.mjs` 6 条。

### 未付款的订单会自己过期

- 判定是纯函数 `saleOrderExpire(orders, { now, hours = 48 })`，只返回需要关闭的 id，不直接改数据：调用方决定什么时候落盘，测试也不必造文件。
- 关闭发生在三处：客户下单前、客户查询前、卖家打开「订单」列表时。前两处是「别让三周前的空购物车挡住今天的买家」，第三处是「不刷新页面也要看到真相」——都只在真的改变了状态时才 save。
- 过期不等于删除，也不等于取消。这笔钱可能两天后才到账，所以 `saleOrderConfirm` 接受 expired，确认后照常签发密钥；`/buy` 的查询会明说「钱如果已经付了，联系卖家仍能补发」。多一个 expired 状态，就是为了不把「没等到」当成「不要了」。
- 面板的「确认收款」按钮对 pending 和 expired 都显示，取消按钮只在 pending：一个已经过期又被卖家确认的订单不该残留取消入口。
- 客户侧 show() 不再把原始 JSON 丢进 pre：密钥、订单行、付款方式、提示分四段打印，密钥单独一行——之前客户拿到的是 {"ok":true,...}，得自己从里面抠。
- 实测（工作区 buy-expire-e2e.mjs）：连下三单后第四单 429 too_many_orders → 把三单时间提到 49 小时前 → 第四单 200 → 查询 expired 并提示已自动关闭 → 面板状态 pending,expired,expired,expired → 卖家确认过期单 paid → 客户查询直接拿到 key。


### 客户不必盯着页面刷新

- `/buy` 加了一个「付款后自动等密钥」按钮：点一下，页面每 8 秒查一次订单，确认收款后密钥直接出现在框里，最多等 10 分钟（75 次）。
- 用 `setInterval` 而不是 `setTimeout` 递归：卖家可能 3 分钟后才看到转账，等一次不够；上限 75 次是为了别让一个忘关的标签页把查询打成 DoS。数量写死而不是可配——这只是一个提示性按钮，不是接口。
- 拿到密钥或出错立刻 `clearInterval`：成功之后继续轮询会把「只显示一次」的密钥反复请求一遍，第二次必然拿到「已经显示过了」。
- 面板订单行现在带等待时长（服务端算好 `hours`，客户端只负责翻译）：`ORD... · 王**@qq.com · 10 积分 / 1 元 · 待付款 · 已等 49 小时`，按年龄一眼看出先处理哪一单，不用回忆哪个先来。
- 实测（工作区 `buy-wait-jsdom.mjs`，用 jsdom 真跑页面脚本、把 8 秒压成 5 毫秒）：第一次查询返回 pending，第二次返回 paid + key → `AUTO_POLL 2 true`，输出里出现密钥；`buy-expire-e2e.mjs` 的 `HOURS [0,49,49,49]` 验证服务端时长。

### 卖家收工：命令行确认收款（ownerPid 是前提）

- 常驻节点没有管理界面，收款尾巴交给 CLI：`--orders` 看单、`--confirm <id>` 确认、`--cancel <id>` 取消。密钥不打印，客户到 `/v1/buy` 自取（只显示一次）。
- 三个 chore 分支在 `apply()` 之后、`--enable` 之前执行并 `process.exit(0)`，所以不会顺手改节点状态；排查顺序也简单：store 有没有写进去，看 `models.json` 就行。
- **真 bug（本轮修）**：孤儿回收的判据是「pid 活着 + 命令行含 llama-server 与模型路径」，命令行进程看到常驻节点正在服务的模型完全符合这个画像，于是把店里的模型杀了——客户拿到密钥却收到 `503 no_model_running`。
- 修法：`runtime` 记录里加 `ownerPid`（`start()` 写入 `process.pid`）。回收前先问「主人还活着吗」，活着就 `continue`，pid/端口/命令行对得上也不动。旧记录没有 `ownerPid` 时退回原行为，升级后第一次重启节点就会补上。
- 代价与取舍：宿主崩溃后若 pid 被无关进程复用，模型会一直占端口；`--force`/重启节点可以收拾。误杀正在营业的模型比留一个占端口的孤儿更贵。
- 日志改写 stderr，stdout 只剩 JSON：`--orders | jq` 与 `--print` 才能脚本化。之前 `[local-models] ready` 这行会混进 stdout，`JSON.parse` 直接炸。
- 顺手对齐计费头：插件写 `x-sale-credits`/`x-sale-balance`，文档与 `/try` 页曾写 `x-lain42-*`（那是另一套自营网关的名字）。现在 CORS 暴露列表两套都有，页面只用真实名字。
- 实测（公网 `https://dev.lain42.top/sale/`）：下单 `ORDMXG7G75J-566R` → `--orders` 看到 pending → `--confirm` 变 paid → `/health` 仍 `ready 1`（模型没被杀）→ 客户取到 `sk-ePB_9Xs…` → 调用 200、`x-sale-credits: 0.001002`、`x-sale-balance: 9.996853` → 第二次取密钥返回「已经显示过了」。
- 单测 `test/reclaim-owner.test.mjs` 2 条：主人活着时记录与进程都在；主人已死则清记录（用 `spawn(process.execPath, ['-e', 'setTimeout…'])` 造两个可控 pid）。
### 新订单通知：一条 webhook，而不是轮询

- 问题：客户在 `/buy` 自助下单后，卖家只能靠面板轮询或 `--orders` 才知道钱到了；夜里三点到账，早上才发现。
- 做法：`saleNotifyUrl`（面板「新订单通知」框 / CLI `--notify`），下单成功后 `void notifyOrder(...)` 发一次 POST；`saleNotifyFormat` 选 json 或 text，`saleNotifyTimeoutMs` 默认 6 秒。
- 刻意的三件事：**不重试**（卖家宁可漏一条，也不要一串重试把 webhook 打进限流）、**超时短**（`AbortSignal.timeout`）、**不阻塞**（`void … .catch(() => {})`，通知失败不能变成客户的下单失败）。
- 载荷只带订单本身：`id`、`credits`、`yuan`、打码邮箱、`--confirm <id>`、站点。密钥与余额永远不进通知——webhook 往往是第三方（ntfy 公共 topic、Bark 服务器）。
- `maskEmail` 是导出函数并单测：`pa***@example.com`；没有 `@` 时只留前两位。
- `saleNotifyLast` 落盘（`at/ok/status/error/ms`），面板一行「上次 13:43:36 ✓」把「我到底配没配对」变成可见事实；`--notify-test` 与真实下单走同一条 `notifyOrder`，测的不是另一段代码。
- 面板与 CLI 共用 op `saleNotifySet`（校验必须 `^https?://`、空串=关闭、`test` 时用 `TEST-0000` 样单）。
- 实测两种格式与 `--notify-test`（退出码 0 / 失败 2），见 docs/PUBLIC-SALE.md。

### 旧版 llama-server：丢参数比让用户读日志便宜

- **只在 `explainServerLog` 判定 `args` 时才重试**。端口被占、显存不够、模型读不了都不是「换个命令行就能好」，重试只会把同一个失败再演一遍。
- **按日志点名的那个参数删，不要走固定阶梯**。固定阶梯在「只缺 `--reasoning`」的构建上会顺手把 flash attention 和 q4_0 KV 缓存一起删掉，速度掉两成还查不出原因。
- **取最后一条匹配，不要取第一条**。日志跨尝试追加，取第一条会一直删两轮前那个已经删掉的参数，直到把可选项全删光。
- **重试上限 6 次**，且 `waitReady` 加了 `isDead` 回调：命令行为错而死掉的进程不该白等满 `startupTimeoutMs`（默认 180 秒）。
- **丢了什么必须回传**。`start` 返回 `dropped`，`running[].dropped` 也写盘，面板用 warn 颜色提示；用户不知道参数被降级，会以为「AI 变笨了」。
- **`ownerPid` 一起写进 runtime**：另一个实例（命令行、第二个窗口）看到 pid 活着且命令行含模型路径时不再误杀，丢掉的是「宿主崩溃后端口被复用」这一种边角情形。
### 一条命令开店：补缺，而不是重装

- **每个开关都必须幂等**。`--ensure-runtime` 先查 `status.serverExeFound`，`--download` 先查目录里有没有这个文件；否则重跑会重下 400 MB，最后没人敢把它写进 `ExecStart`。
- **`--start` 必须能吃目录别名**。下载完的 id 是 `m_<uuid>`，让用户去 `models.json` 里抄一个 uuid 是纯自找的步骤；别名 → 文件名 → `models.path` 结尾匹配，三段就能翻译。
- **等待作业要有终止条件**。运行时的状态机是 `state` 字段（`done`/`failed`/`cancelled`），下载看 `catalog[alias].downloaded`；只看 `progress` 永远等不到结束。
- **真要抓类型**：`resolveRuntimeAsset` 曾经把「名字数组」和「资产对象」混着用——`pickRuntimeAsset` 收的是字符串，紧接着又读 `hit.name` / `hit.browser_download_url`，于是 URL 变成 `.../undefined`，GitHub 回 403，面板只显示「下载失败：HTTP 403」。API 能通时才复现，API 被限流走表回退时反而是好的，所以第一版 e2e 全绿。现在拆出 `pickRuntimeAssetInfo(assets, pattern)` 并单测三条。
- **回退路径也要有测试**：`runtimeAssetName()`（表）与 API 是两条路，e2e 只覆盖了后者一次，前者靠单测守。### 开店清单：把「下一步做什么」写进界面

- 全新安装的面板是一堵输入框：运行时没装、模型没加、售卖端口关着，用户不知道第一件事该点哪里。
- `saleReadiness(view)`（模块级导出）把 7 项检查算成 `{ steps[{key, done}], done, total }`：runtime / model / running / selling / publicUrl / keys / entry。
- 判断材料来自 `saleState()` 已有的字段，外加 `view.serverExeFound = Boolean(resolveServerExe(cfg, storeDir))`——客户端不重复推断，宿主说了算，界面不会和现实打架。
- `entry` 一项把「试用」和「购买」并成「有自助入口」：只开售卖却既不开放试用也不开购买，等于挂着价目表的关门店。
- 面板在 `readiness.done < total` 时逐行渲染 `✓`（灰）与 `✗ · 下一步`（琥珀色），全绿时收成一行「开店清单：全部就绪（7 项）」。
- i18n 16 键（7 个标签 + 7 条提示 + 标题/全绿），中英双语；`test/locale.test.mjs` 的两条守门断言保证不漏。
- 单测 `test/sale-readiness.test.mjs` 4 条（空状态 7 项全开、满配全绿、停着的模型与裸域名不算完成、试用单独也能算入口）；jsdom `ui-sale.mjs` 断言 `SHOWS_READY`，`ui-locale.mjs` 断言英文 `Setup 5/7` 与两条提示。
### 每日简报：让卖家的手机会自己响

- 面板已经有一份 `saleBrief` 文本，但只有打开窗口的人才看得到。日报的价值在「你不看的时候到」。
- `saleDigestDue(lastDay, at, now)`（模块级导出）比的是**日键**而不是时间戳：`lastDay === 当天` 就不发。这样重启、合盖、定时器晚触发都不会重复发，也不会漏发一整天。
- 没有单独的通知地址：复用 `saleNotifyUrl`，卖家只维护一个 webhook（ntfy / Bark / Server酱 / 自建），两种噪音走同一条线。
- 一个 60 秒的 `setInterval`（`unref()`，不拖住进程）检查是否到点；到点就把 `saleBrief` 的文本 POST 出去，结果记进 `saleDigestLast`（面板显示「上次 09:30 ✓」）。
- 「现在发一份」是 `saleDigestNow`，强制发送但会把**今天**记为已发——免得手动看完之后到点又来一条。
- CLI 同款：`--digest 09:30` 存时间、`--digest-now` 立刻发（失败退出码 2），脚本类卖家不需要面板。
- 单测 `test/digest.test.mjs` 5 条（未到点不发、到点发、当天只发一次、昨日已发今天到点再发、`25:00`/`9`/`0900` 一律不认）；工作区 `digest-e2e.mjs` 用真 HTTP 接收端验证载荷 `{event:'shop.digest',day,text}`。
### 市场里的「装得下吗」：在下载 20 GB 之前先说清楚

- 面板的 `status` 本来就返回硬件预算（`hardware.vramMiB`，推荐引擎用的同一份），市场标签拿它跟自己挂载时读一次，不必每行再问一次宿主。
- `tooBigFor(bytes, budgetMiB)` 的阈值是 **94%**：权重之外还要放 KV 缓存和计算缓冲，文件已经占满预算的模型几乎一定起不来。
- 只做提示，不禁用按钮：给另一台机器下载、先囤着以后再跑，都是合理需求。
- 零预算（探测不到显卡/内存）时不提示——「不知道」不能写成「装不下」。
- ui-market.mjs 的假 `status` 给 8192 MiB 预算，于是 18.4 GB 的条目命中、2.3 GB 的条目不命中，断言 `MARKET_WARNS_TOO_BIG` 与 `MARKET_NO_FALSE_WARNING`（页面上只出现一次警告）。
### `--smoke`：开张前在终端跑一遍真调用

- 面板里那张「自检一次」只能给开着窗口的人用；服务器上用 SSH 的卖家需要同一套答案，还要一个能进 `set -e` 的退出码。
- 七步与面板一致：售卖端口 / 模型在跑 / 发临时密钥（余额 1，用完即删）/ 真实调用（非流式 + 流式各一次）/ SSE 帧 / 计费到账 / 台账落行。
- 所有 `ok` 退出 0，任一 `FAIL` 退出 1；脚本里 `--smoke || systemctl --user restart ...` 就是一条告警线。
- 只在 `--smoke` 时走到 `process.exit`，普通人启动节点不受影响；`disposers` 会先卸载插件再退出，不留端口。
- 实测（假 upstream，SSE + usage 5/7）：七步全绿、`credits 0.000049`；把 `--start` 去掉后 `FAIL 模型在跑 - 没有登记任何模型`、退出码 1。
- 注意假 upstream 的模型记录必须带 `apiKey: 'server-key'`，否则插件转发时拿到 401/502 —— 这是测试脚手架的事，不是 `--smoke` 的事。
### 失败调用：台账只记成功的，那失败去哪了

- 客户说「就是调不通」，台账里却一行都没有——因为流水只写 2xx。看不见失败，卖家就只能猜。
- `saleFailureSummary(entries, now, windowMs=3600000)`（模块级导出）按 code 归并、按次数降序；窗口最小 60 秒，避免有人问「1 毫秒内的真相」。
- 记录点在 `saleError`：所有 401/402/403/404/413/429/502/503/504 都从这里出去，一处埋点覆盖全部错误码，不用每个分支各写一次。
- `res.__salePath` 在 `saleHandler` 开头写入，于是每条失败都带路由（`/v1/chat/completions` vs `/v1/models`）——问题出在调用还是列模型，一眼分得清。
- 内存里只留 300 条：扫描器打 401 不该把卖家磁盘或内存拖垮；失败是实时信号，不是账目。
- 面板一行：`最近 1 小时失败 2 次（missing_key × 1 · rate_limited × 1）`，零失败时灰字「最近 1 小时没有失败的调用」。
- 单测 `test/sale-failures.test.mjs` 4 条；e2e：无密钥 401 + 打满 rpm 429 之后 `byCode` 正好是 `{missing_key:1, rate_limited:1}`、`last.path=/v1/chat/completions`。
### 空闲让位：用「最后一次结算」当安静证据

- 判据不是「进程还在跑」也不是「没人连」，而是**最后一次已结算调用的时间**（`saleLastUse`）。流式回答在最后一个 token 后才结算，所以正在返回的对话永远算「刚用过」，不会被换下。
- 冷启动那一刻也算活动：`model.runtime.startedAt` 参与取最大值，否则「刚加载好、还没人调」的模型会被下一个请求立刻踢掉，来回抖动。
- 只有**全部**在跑模型都安静够久才换：一张卡上同时跑两个模型时，换一个是没意义的（另一个仍占着显存）。
- 默认 `0` = 永不换。这是安全默认：让位会掐断别人的流只是概率问题，而卖家开了它才代表他知道自己只有一张卡。
- 阈值从面板读 `state.saleSwapIdleMs`，改完不用重启（与 `saleMaxInflight` 同理）；`saleSwapSet` 只做 `0..86400000` 的整数校验。
- 被换下的模型不再自动起；下一次请求按「按需启动」的路径重新加载，`saleStarts` 保证并发只加载一次。
