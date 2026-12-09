# dsh-local-models

在 DeepSeek Harness 里跑本地 GGUF 模型。加一个模型 → 看它的真实参数 → 启动 → 直接出现在模型选择器里。

不需要手写配置文件，不需要记命令行参数。

## 它做什么

| 能力 | 说明 |
|---|---|
| 内置文件浏览器 | 任意盘符、任意目录选 `.gguf`，不依赖系统对话框 |
| 读取文件头 | 架构、层数、有几层带 KV、原生上下文，约 400 ms |
| 预检卡片 | 添加前就告诉你会用多少显存、能开多大上下文、同目录有哪些配套文件 |
| 推荐启动参数 | 按你的显卡算，不是拍脑袋 |
| 自动注册 | 启动后自动出现在模型菜单，停止后自动移除 |
| 上下文档位 | 4K…1M 九档 + 自定义（单位 K），超预算会警告 |
| 视觉 / 思考开关 | 分别控制 mmproj 与 `--reasoning`，都带真实状态显示 |
| 局域网访问 | 一键开放，自动生成 `sk-` 密钥，支持 OpenAI 兼容调用 |
| 孤儿进程回收 | 插件重载后清理上一会话遗留的 llama-server |

## 安装

### 一键安装（推荐）

```bash
git clone https://github.com/lilyco-42/dsh-local-models.git
cd dsh-local-models
./install.sh
```

脚本只依赖 bash 3.2+ 与 node，在下面三个平台都跑得通：

| 平台 | 入口 | 说明 |
|---|---|---|
| Linux | `./install.sh` | 自动从 GitHub release 拉对应后端（vulkan / rocm / cuda / cpu）的 llama.cpp 构建 |
| macOS | `./install.sh` | 取 `macos-arm64` / `macos-x64` 构建，后端 metal |
| Windows | `bash install.sh`（Git Bash / MSYS2） | 取 `win-vulkan-x64` 等 zip，用 `unzip` 或 PowerShell `Expand-Archive` 解压 |

它会做完四件事：把 llama-server 落到 `$DSH_HOME/local-models/bin/`、把插件 `link:` 进 profile 的 `package.json` 并加进 `dsh.profile.bundles`、在 `cordis.patch.yml` 里写一段带标记的配置（重跑只替换自己那段，不动别人的内容）、可选下载一个能直接跑的 GGUF 并登记进模型清单。

常驻参数：

```bash
./install.sh --dry-run                 # 只打印将要做什么
./install.sh --backend cpu             # 没有可用加速器时
./install.sh --model qwen3-1.7b        # 顺带下载并登记一个模型（见下表）
./install.sh --model-repo OWNER/REPO --model-file FILE[,FILE2]   # 表里没有的模型
./install.sh --model-url URL           # 直接给 GGUF 地址
./install.sh --server-exe /path/to/llama-server   # 复用现成二进制，不下载
./install.sh --uninstall [--purge]     # 撤销（--purge 连模型与二进制一起删）
```

装完重启 DSH：加载器只在启动时读 profile。

### 下载模型（国内镜像优先）

`--model` 从内置表里挑，`./install.sh --list-models` 看全部（23 个，均为 Q4_K_M）：

```
qwen3-0.6b   0.4G   最快，适合验证链路
qwen3-4b     2.3G   推荐起步
qwen3-8b     4.7G   8GB 内存可跑
qwen3-14b    8.4G   需 16GB 内存
qwen3-30b-a3b 17.3G MoE 激活 3B
qwen2.5-coder-7b 4.4G 写代码
deepseek-r1-qwen-7b 4.4G 带推理
… 另有 qwen3-32b / qwen2.5-0.5b~7b / coder-14b / llama-3.2 / gemma-2~3 / phi-4-mini / mistral-7b
```

下载默认走国内镜像，`--mirror` 可选 `auto`（默认）、`hf-mirror`、`modelscope`、`huggingface`。`auto` 的尝试顺序是 `$HF_ENDPOINT` → `hf-mirror.com` → `modelscope.cn` → `huggingface.co`，前一个源失败自动换下一个。

- 断点续传：先写 `<文件名>.part`，下载完校验字节数再改名，中断后重跑会接着下（实测 41MB 残片续传到 491400032 字节成功）。
- 多片模型：`--model-file a-00001-of-00002.gguf,b-00002-of-00002.gguf`，只登记第一片。
- 表内模型带期望字节数，大小不符不会把半截文件登记成模型。

实测（本机千兆宽带，AMD 780M）：hf-mirror 396MB 约 18s（≈22MB/s），ModelScope 1.1GB 约 95s（≈12MB/s）。

### 没有 llama-server？面板里直接装

插件装好后，如果本机还没有 `llama-server`，面板顶部会自己说出来，并给一个按钮：

```
还没有可用的 llama-server。已查找：插件配置 serverExe、环境变量 LLAMA_SERVER、
<模型目录>/bin/llama-server、PATH。
[下载运行时（约 40 MB）]  下载 18.2 MB
```

点下去，宿主按「平台 + 架构 + 探测到的后端」从 llama.cpp releases 取对应资产：

| 平台 | 后端 | 资产 |
| --- | --- | --- |
| Linux x64 | vulkan / rocm / cuda / cpu | `bin-ubuntu-vulkan-x64` / `bin-ubuntu-rocm-<ver>-x64` / `bin-ubuntu-cuda-<ver>-x64` / `bin-ubuntu-x64` |
| Linux arm64 | cpu | `bin-ubuntu-arm64` |
| macOS arm64 / x64 | metal | `bin-macos-arm64` / `bin-macos-x64` |
| Windows x64 | vulkan / cuda / cpu | `bin-win-vulkan-x64` / `bin-win-cuda-<ver>-x64` / `bin-win-cpu-x64` |
| Windows arm64 | cpu | `bin-win-cpu-arm64` |

下载先走 GitHub，被墙时自动换 `gh-proxy.com` / `ghfast.top`；解包（tar.gz 或 zip）、连 `libggml*` 一起放进 `<模型目录>/bin/`、`chmod 755`、跑一次 `--version` 校验，全部在后台完成，面板显示阶段与字节数。装完 `resolveServerExe()` 立刻能找到它，不用改配置、不用重启。

固定版本用 `llamaBuild`：

```yaml
config:
  llamaBuild: b13070     # 留空跟随插件内置版本
```

命令行安装（`install.sh`）走同一张表，两种装法不会给出不同的二进制。

### 一键试用：装完就能对话

模型列表为空时，面板除了「添加本地模型」还会给一个按钮：

```
[一键试用（自动装运行时 + 下载 Qwen3-0.6B + 启动）]
检查运行时 → 下载 Qwen3-0.6B-Q4_K_M.gguf 96.4 MB / 378.3 MB → 登记模型 → 启动模型
完成：模型已启动并接入模型选择器
```

一条流程做四件事，顺序和手动操作完全一致（同一批代码路径，所以这里能跑通，手动按钮也能跑通）：

1. 找不到 `llama-server` 就装上（上一节那张平台表）；
2. 从内置目录下最小的 Qwen3-0.6B（约 378 MB，国内镜像优先）；
3. 读文件头、算推荐参数、登记进模型列表；
4. 启动并写入宿主 provider，模型选择器里立刻能选到。

全程在后台跑，面板显示阶段和已下载字节；失败会停在那一步并给出宿主原话，不会静默。

### 接入失败时会说出来

写宿主 provider 需要两件事：`configEditor` 服务、以及一行 id 为 `llm-pi-ai` 的配置。宿主升级后改名或换实现，注册就会变成静默空操作——模型能跑，但选择器里永远看不到。

现在两个层面都会显式提示：

```
这个 profile 无法自动接入模型选择器：宿主里没有 llm-pi-ai 配置行，模型只能通过它的 /v1 地址直接调用。
无法接入模型选择器：找不到 llm-pi-ai 配置行，无法自动注册
```

上面一行是 profile 级别的（每次 `status` 都重新检查），下面一行是单个模型级别的（注册失败的原因留在宿主的 `providerIssues` 里）。两种情况都可以用卡片上的 `http://127.0.0.1:<port>/v1` 继续用。

### 从 tarball 安装（离线 / 内网）

`npm pack` 出来的包自带 `install.sh` 与 `tools/`，解开就能装，不需要 clone：

```bash
npm pack                      # → dsh-local-models-0.2.0.tgz
tar -xzf dsh-local-models-0.2.0.tgz
cd package && bash install.sh --profile "$DSH_HOME/profiles/desktop" -y
```

打包内容自查：`npm run check:pack`——它比对 `package.json` 的 `files` 与实际清单，缺 `install.sh`、`tools/connect-relay.mjs` 这类文件会直接失败（这两个都曾经因为不在 `files` 里而从包里消失）。模型权重、`models.json`、`sale-home-*` 沙箱目录与 `.bak-*` 备份也在禁止清单里。
### 手动安装

自己准备 `llama-server`（[llama.cpp releases](https://github.com/ggml-org/llama.cpp/releases)），或在 profile 里声明插件：

```json
{
  "dependencies": {
    "dsh-local-models": "link:/path/to/dsh-local-models"
  }
}
```

二进制有三种被找到的方式，按顺序尝试：配置里的 `serverExe` → 环境变量 `LLAMA_SERVER` → `$DSH_HOME/local-models/bin/llama-server` → `PATH`。所以手动安装只需要写最小配置：

```yaml
- id: dsh-local-models
  config:
    portStart: 8200
    threads: 8
    attachProjector: true
    autoStart: false
```

> 三元量化（如 TQ1_0）等特殊量化需要对应的 fork，上游版可能不认。

### 非 NVIDIA 显卡

显存探测支持 `nvidia-smi`、`rocm-smi`（AMD APU / dGPU，实测 780M 报 6.3–7.1 GB 预算）、macOS 的统一内存（`totalMem × 0.65`，`source: unified-memory`，后端 metal），以及拿系统内存兜底的 CPU 路径。想强制某种后端：

```yaml
config:
  backend: vulkan        # auto | vulkan | rocm | cpu
  device: 'Vulkan0'      # 多卡时选设备
  gpuLayers: null        # null=全上，cpu 后端自动 0，也可手填层数
  vramOverrideMiB: 0     # 探测不准时手动指定预算
  extraArgs: []          # 原样追加给 llama-server
  hfToken: ''            # 私有/gated 仓库；留空则读 $HF_TOKEN / $HUGGING_FACE_HUB_TOKEN
```

## 接入云端供应商（中转站 / 任意 OpenAI 兼容端点）

`tools/connect-relay.mjs` 把任何 OpenAI 兼容端点一次性写成 DSH 的 provider：模型清单从端点的 `/v1/models` 现拉，密钥从凭据库读，写完可选打一次真实对话验证。默认目标是 `https://dev.lain42.top/relay/v1`。

```bash
# 仓库内直接用
node tools/connect-relay.mjs --id devlain42 --replace --verify

# 或者一条命令，不落盘
curl -fsSL https://raw.githubusercontent.com/lilyco-42/dsh-local-models/main/tools/connect-relay.mjs \
  | node --input-type=module - --id devlain42 --replace --verify
```

| 参数 | 作用 |
|---|---|
| `--url` | 端点根地址，写不写 `/v1` 都行（默认 `https://dev.lain42.top/relay/v1`） |
| `--id` / `--name` | provider 键名与显示名（默认 `devlain42`） |
| `--key-env` | 密钥环境变量名，默认 `<ID 大写>_API_KEY` |
| `--key` / `--key-file` / `--save-key` | 直接给密钥、从文件读、或写进 `~/.dsh/.credentials.yaml` 的 `refs` |
| `--max` / `--filter` / `--exclude` / `--no-exclude` | 截断或筛选模型；默认剔除嵌入、重排、TTS/ASR、生图生视频这类不能当对话模型用的条目 |
| `--free-only` / `--no-free` | 只看 `free:` 前缀的模型，或排除它们 |
| `--api` | `openai-completions`（默认）/ `anthropic-messages` / `openai-responses` |
| `--replace` | 同名 provider 已存在时整段替换（保留旧的 `retryPolicy` 等手写字段，只重写身份与模型表） |
| `--verify` / `--verify-model` | 写完用密钥打一次 `chat/completions` |
| `--list` / `--dry-run` / `--remove` | 只列清单、只打印将写入的 YAML、删除该 provider |
| `--profile` | 指定 profile 目录，默认 `~/.dsh/profiles/desktop` |

实测（`dev.lain42.top/relay`，2026-12-09）：端点 474 条模型，剔除 85 条非对话条目后写入 389 条；`--verify --verify-model deepseek-v3.2` 返回「在线」，11 tokens / 3.7s。写前自动备份为 `cordis.patch.yml.bak-relay-<时间戳>`。

写进去的东西长这样，DSH 只在插件加载时读配置，所以改完要重启客户端：

```yaml
- id: llm-pi-ai
  config:
    providers:
      devlain42:
        displayName: devlain42
        apiKeyEnv: DEVLAIN42_API_KEY
        api: openai-completions
        baseURL: https://dev.lain42.top/relay/v1
        models:
          - id: deepseek-v4.1-flash
            name: deepseek-v4.1-flash
```

密钥有三种来源，按顺序取：`--key` / `--key-file`、环境变量、`~/.dsh/.credentials.yaml` 的 `refs`。配置文件里永远只有变量名，不写密钥值。

### 界面语言

面板向宿主的 `ctx.locale` 注册 `local-models` 命名空间的 zh/en 字典：面板名、四个标签、启动失败的五类提示会跟随客户端语言（英文为 `Local models` / `Installed` / `Market` / `Relay` / `Selling`）。旧宿主没有 locale 服务时 `t()` 退化成恒等函数，面板照常显示中文，不会因为缺服务而空白。表单与空状态这类长文案还在中文，按块迁移中。

### 在面板里接入（不用重启）

侧边栏「本地模型」→「中转站」标签：填地址、供应商 id、密钥，点「接入」。宿主侧走的是配置编辑器与凭据服务，写完立刻通知 `llm-pi-ai`，模型菜单里当场就能选，不需要重启客户端。

接入成功后宿主还会拿第一个模型打一次真实对话（`max_tokens: 64`，够推理模型先想完再答），把「模型表写进去了」和「真的能回答」分开报告：成功显示「验证通过：deepseek-v4.1-flash → “在线”（929 ms，61 tokens）」，失败显示「模型表已写入，但验证失败：…」。单个上游挂掉不影响结论——最多换 4 个模型重试。

| 字段 | 说明 |
|---|---|
| 地址 | 端点根地址，不带 `/v1` 会自动补 |
| 供应商 id | 写进配置的键名，同时决定密钥变量 `<ID>_API_KEY` |
| 密钥 | 只写进凭据库；留空则沿用库里已有的同名密钥（端点公开时也可以留空） |

与命令行版的区别：面板版一次只写一个 provider、固定 `openai-completions`、不做 `--max`/`--filter` 截断（端点有多少对话模型就写多少），换来的是无需重启。需要挑模型、换协议、或改 `retryPolicy` 之类手写字段时用命令行版。

## 用法

1. 侧边栏点「本地模型」
2. 「市场」标签里要么直接下载内置目录的模型（23 个），要么在顶部搜索框里搜 Hugging Face 上的任意 GGUF 仓库、展开挑一个量化版本下载（镜像优先，可续传、可取消、带进度与速率）；也可以「添加本地模型」→ 选一个已有的 `.gguf`
3. 看预检卡片：显存够不够、推荐多少上下文、有没有配套的投影器
4. 确认添加
5. 点「启动」，约 8 秒后就绪
6. 打开模型菜单，选它，开始聊

模型运行时会监听 `http://127.0.0.1:8200/v1`，任何 OpenAI 兼容客户端都能接。

「市场」标签和 `install.sh --model` 共用同一张模型表，落盘位置也一样（`<模型目录>/<文件名>.gguf`），所以两边下载的模型互相认。下载走同一条镜像顺序，先写 `.part` 再校验字节数，中断后再次点下载会从断点续传。

### 搜索 Hugging Face（不限内置目录）

内置表只有 23 个常用模型，剩下的一次性挑选走搜索：

1. 「市场」顶部输入关键词（`qwen3 coder`、`deepseek r1`、作者名也行），回车或点「搜索」
2. 结果按下载量/点赞/更新时间排序，点一行展开该仓库的全部 `.gguf` 文件及字节数
3. 单个文件点「下载」即可，进度条、速率、取消都和内置目录一致；下完自动登记成模型（分配端口、算推荐参数）

搜索和文件列表都走 HF 官方 API（`/api/models`、`/api/models/<repo>?blobs=true`），请求顺序同样是 `$HF_ENDPOINT` → `hf-mirror.com` → `huggingface.co`——镜像站不带 API 时会自动落到官方域名，下载文件本身仍走镜像。

私有或 gated 仓库需要令牌，三种给法（优先级从高到低）：配置项 `hfToken`、环境变量 `$HF_TOKEN`、`$HUGGING_FACE_HUB_TOKEN`。令牌只在请求头里带，不写日志。

## 对外销售：每人一把密钥

想让别人用你机器上的模型，最省事的不是把局域网开关打开再把同一个 `sk-` 发给所有人——那把密钥一泄露就得通知全部客户。面板里的「售卖」标签做的是另一件事：插件在 `salePort`（默认 8890）上起一个小代理，**每个客户一把自己的密钥**，各自可停用、可删除、可单独计数。

```
面板 → 售卖 → 开始对外销售
面板 → 售卖 → 填客户名 → 新建密钥   （明文只显示这一次，插件只存 sha256）
```

客户那边就是一个标准的 OpenAI 客户端：

```bash
curl http://<你的地址>:8890/v1/chat/completions \
  -H 'Authorization: Bearer sk-…客户自己的密钥…' \
  -H 'content-type: application/json' \
  -d '{"model":"local/<模型 id>","messages":[{"role":"user","content":"你好"}]}'
```

| 行为 | 说明 |
| --- | --- |
| 密钥 | `sk-` + 24 字节 base64url；库里只留 sha256 与前缀，明文只在创建时返回一次 |
| 转发 | 客户密钥在代理处被换成该模型自己的 `apiKey`，客户永远看不到它 |
| 模型选择 | `model` 写 `local/<模型 id>`；留空则用该密钥名下的第一个在跑模型 |
| 计数 | 每次 2xx 调用的 `usage` 累加到这把密钥（缺 usage 时按字符估算），面板可见次数与 token |
| 失败 | 缺密钥 401、密钥无效/停用 401、模型没在跑 503、模型不属于这把密钥 403 |
| 计费 | 按 `usage` 从这把密钥的余额里扣「积分」；余额扣到 0 以后下一次调用直接 402 |
| 限速 | 每把密钥可设「每分钟次数」，超了 429（先判限速再判余额） |
| 对账 | 非流式响应带 `x-sale-credits`（本次扣费）与 `x-sale-balance`（剩余）；流式没法在头里报价，只在结束时结算 |
| 流水 | 每次 2xx 调用追加一行 JSON 到 `<模型目录>/sale-ledger.jsonl`（0600），面板底部「最近调用」就是它 |
| 自助查询 | 客户自己 `GET /v1/me` 看余额、限速、累计 tokens；**余额为负或已被限速时照样能查** |
| 日报 | 面板顶部一行「今日 N 次 · M tokens · X 积分 · 累计 … · Top 客户」，全部从流水现算 |
| 额度 | 每把密钥可选「额度/周期」：花费到顶再调返回 403 `quota_exhausted`，与余额无关；面板「归零」把本周期花费清零 |
| 清单 | `GET /v1/models` 按密钥白名单返回**可售清单**，停着的模型也列出来并标 `ready:false`；`GET /v1/models/<id>` 单查 |
| 公网 | 反代到 `salePort` 并在面板填「对外地址」，接入说明就会印 https 入口；做法见 [docs/PUBLIC-SALE.md](docs/PUBLIC-SALE.md) |
| 说明 | 建好密钥后自动出现「客户接入说明」，含 BASE_URL / API_KEY / 一行 curl / 价格，点「复制说明」直接发微信 |
| 走势 | 前三名客户各一行 `老王 ▁▂▅█ 0.002100 积分`，按天花费画成迷你柱；数据来自 `saleReport.top[].days` |
| 超时 | 「上游 300 秒无响应回 504」，配置项 `saleTimeoutMs`；请求体上限 `saleMaxBodyMb`（默认 32） |
| 断线 | 客户中途挂断就中止上游；流式按已送达 token 结算，非流式整单不收费 |
| 日额度 | `dailyQuota` 按本地日历日自动归零，超了回 403 `daily_quota_exhausted`；`/v1/me` 能看到 `daily_spent` / `daily_day` |
| 试用 | `POST /v1/trial {"email"}` 自助领密钥（一邮箱一次、一地址一天一次），`GET /v1/trial` 看条款；面板一个开关 |
| 开店清单 | 售卖标签顶部列出 7 个检查项（运行时 / 有模型 / 在跑 / 已开卖 / 对外地址 / 客户密钥 / 自助入口），没做到的写清下一步该干哪件；全绿时收成一行 |
| 落地页 | 浏览器打开销售端口根路径就是价目表 + 调用示例，不再是 404 |
| 自助购买 | 浏览器打开 `/buy`：客户选套餐 → 拿订单号与付款说明 → 转账 → 卖家「确认收款」→ 客户在 `/buy` 查询取密钥（只显示一次）。没有支付网关，确认这一步是人做的。订单 48 小时没人付款会自动过期（`orderExpireHours` 调），过期后不再占用客户「最多 3 个未付款订单」的名额，记录仍在——钱晚到两天，卖家照样能确认收款补发。客户付完款不必反复刷新：点「付款后自动等密钥」，页面每 8 秒查一次，确认收款后密钥直接出现 |
| 收款记录 | 每次 `+100` / `−100` 都记一行（时间、金额、余额、备注），面板「收款记录」可查；结账时不用再问「谁付了多少」 |
| 客户自查 | `GET /account` 粘密钥看余额、额度、累计调用，不用写代码 |
| 自愈 | 模型进程自己死了（驱动重置、OOM、被外部杀掉）会自动拉起；有意停止的不重启，同一 10 分钟内最多 `autoRestartMax`（默认 3）次 |
试一次：客户打开 `/try`，粘密钥、说一句话就能看到回答和这次扣了多少积分（读 `x-lain42-credits`）；页面直接打真实 `/v1/chat/completions`，密钥只留在这一页，不写 localStorage。
换密钥：密钥泄漏时客户自己就能换——`POST /v1/rotate`（带旧密钥）或 `/account` 页的「换一把密钥」，旧密钥立即失效，余额、额度、累计用量全部保留；面板密钥行的「换一把」是卖家代换。
全店排队上限：`saleMaxInflight`（面板「同时在途」框，0 = 不限）限制整个店铺同时在途的请求数，钱花不出去的时候也挡不住别人把队列排满；超了回 `503 queue_full` 并带 `retry-after: 3`，而不是让客户端等到 504 超时。
崩了会自己起来：llama-server 被驱动重置或 OOM 带走时，插件按 2s → 4s → 6s 的间隔把它拉回来，面板「售卖」标签一行显示「崩溃自动重启：开 · 上次 13:43:36 第 2 次」；连续 3 次都失败就停手并显示「已连续失败 3 次，停止重试」，避免一个坏二进制把 CPU 打成风扇。**有意停止**、以及**启动后从未就绪**的进程不会重试——那是用户的选择或一个需要人看日志的错误。
跨域（CORS）：默认不允许浏览器直接调用。要给自己网页用就填来源（`https://app.example.com`，或 `*.example.com` 覆盖所有子域与主域），多个用逗号分隔，`*` 是全部放开——公开端口上不要随手填 `*`，任何网页都能花掉泄漏的密钥。预检 `OPTIONS` 由插件直接 204 应答，浏览器能读到 `x-lain42-credits` / `x-lain42-balance` / `x-ratelimit-*`。
| HTTPS | 配 `saleTlsCert` / `saleTlsKey` 即可直接对公网开 TLS，不必非挂反代（证书读不到时自动退回 http 并在面板说明原因） |
| 导出 | 「导出流水 CSV」按钮，字段与 `sale-ledger.jsonl` 一致；含逗号的客户名按 RFC 4180 加引号 |
| 空闲让位 | 单卡可上架多个模型：客户点另一个模型时，只要正占卡的模型已空闲满阈值（`saleSwapIdleMs`，默认 0 = 永不换）就让位，否则仍返回 `503 gpu_busy` |
| 失败调用一览 | 面板顶部一行「最近 1 小时失败 N 次（missing_key × 3 · rate_limited × 1）」——客户说「调不通」时先看这行，不用翻日志 |
| 开店自检 | 面板「自检一次」同款，CLI `--smoke` 打印七步并在失败时退出 1：端口、在跑模型、临时密钥、真实调用、流式帧、计费、流水 |
| 装得下吗 | 市场里每个模型都对着本机预算标一句「这个文件约 X，本机可用预算只有 Y」，20 GB 的模型不会再默默下完才发现加载不了 |
| 每日简报 | 面板填「每天几点发」（或 CLI `--digest 09:30`），到点把当天简报推到新订单同一个 webhook；同一天只发一次，手动「现在发一份」也算当天已发 |
| 新订单通知 | 面板「新订单通知」填一个 webhook（ntfy.sh / Bark / 自建），客户下单就推送；载荷只带订单号、金额、打码邮箱与 `--confirm` 命令，没有密钥。单次尝试 6 秒超时，通知挂了也不影响客户下单。面板「发一条测试」走同一条路径 |
| CORS | 默认不让浏览器直连；填了 `saleCors` 才放行指定来源（`*` 是全部放开），预检 `OPTIONS` 由插件直接 204 应答 |
| 重启 | `saleEnabled` 与密钥表都存在模型库里，客户端重启后代理自动回来 |

地址列表取本机所有非回环 IPv4，包括 EasyTier/Tailscale 这类虚拟网卡，所以接进虚拟局域网后，直接把 `http://10.x.x.x:8890/v1` 发给对方即可。要暴露到公网，在前面加一层反代并透传 `Authorization`——pingap/nginx 的完整配置与三处易踩的坑（`weight` 要高于兜底 location、`rewrite` 去掉前缀、请求体 ≥ 32 MB）写在 [docs/PUBLIC-SALE.md](docs/PUBLIC-SALE.md)。

### 不开窗口也能开店：headless 售卖节点

面板里的售卖只在桌面应用活着时有效。要让它像服务一样常驻（关机重启自动回来、不依赖 GUI），用仓库自带的：

```bash
node tools/serve-sale.mjs --store ~/.dsh-sale/local-models --port 8890 \
  --server-exe /opt/llama.cpp/build/bin/llama-server \
  --public-url https://api.example.com/v1 --enable \
  --trial --trial-credits 0.2 --buy --buy-note "微信转账后联系卖家确认" \
  --plans "10:1,50:5,200:20" --start <模型 id>
```

它用同一份插件代码，但只装载 HTTP 那一半：没有 slots、没有面板。`--store` 请指向**独立目录**（桌面应用那份的端口会打架），`deploy/dsh-local-model-sale.service` 可直接放进 `~/.config/systemd/user/`。

`--trial` 让陌生人在落地页领一把试用密钥（每邮箱一次、每地址一天一次），`--buy` 让 `/buy` 真的能下单——两个开关都开，陌生人的路径就是完整的：落地页 → 领试用 → 调用 → 余额见底 → 下单 → 卖家确认收款 → 页面取密钥。只开试用不开购买是死路：客户用完积分没有地方付钱。

收款这一步不用开面板：节点自身的命令行就能查单、确认、取消，适合 SSH 上去干一把就退。

```bash
# 看所有订单（paypal/微信转完账以后对一下）
node tools/serve-sale.mjs --store ~/.dsh-sale/local-models --orders | jq '.orders[] | {id,status,credits,yuan,email}'

# 确认收款 —— 密钥立刻生成，客户在 /v1/buy 用订单号取（只显示一次）
node tools/serve-sale.mjs --store ~/.dsh-sale/local-models --confirm ORDMXG7DS2H-B3PS

# 收款超时/客户改主意就取消
node tools/serve-sale.mjs --store ~/.dsh-sale/local-models --cancel ORDMXG7DS2H-B3PS
```

命令行进程会和常驻节点共用同一个 store：它启动时的孤儿回收只清理**主人已退出**的模型（`runtime.ownerPid` 还活着就放手），所以确认收款不会把正在服务的模型带走。stdout 是纯 JSON（日志走 stderr），可以直接喂给 `jq`。

### 计费：积分、余额、限速

价格单位是「积分 / 百万 token」，1 元 = 10 积分，与面板上其他地方一致。默认输入 1.5、输出 6；新建密钥时可以单独给这把密钥设一个价（`inputPerM` / `outputPerM`），也可以留着用全局价。

```
面板 → 售卖 → 默认价格 [1.5] [6] → 改价
面板 → 售卖 → 余额 [10] 次/分 [60] → 新建密钥
面板 → 售卖 → 密钥行上的 +100   （充值；负数就是扣回）
```

| 余额字段 | 含义 |
| --- | --- |
| 空 | 不计量：这把密钥调用不计费、不限制余额（老行为） |
| 数字 | 计量：每次 2xx 从余额里扣 `prompt×输入价 + completion×输出价`，精确到 1e-6 积分 |

扣到 0 或负数后，这把密钥的下一次调用返回 402 `insufficient_credits`，别的密钥照常。

402 的那句话就是客户唯一会读到的收款说明，所以它由卖家自己写，不写「请联系管理员」：

```
面板 → 售卖 → [微信转账 30 元，备注密钥前三段] → 保存说明
```

存下之后同一个句子出现在四处：402 的 `message`（`余额不足：-0.000004 积分。充值方式：微信转账 30 元，备注密钥前三段`）、`/v1/me` 的 `topup_note`、`/account` 页顶部的「充值方式」、以及面板里那份粘贴给客户的接入说明（末行 `充值：…`）。留空则退回通用文案「请联系卖家充值后重试」，配置项 `saleTopupNote` 可以给新装的人一个默认值。

客户可以自己查账，不用来问你：

```bash
curl -s http://127.0.0.1:8890/v1/me -H 'Authorization: Bearer sk-…'
# {"object":"account","key":"sk-O1VZxzL…","credits":4.997908,"rpm":0,
#  "requests":2,"prompt_tokens":27,"completion_tokens":335,"pricing":{"input":1.5,"output":6}}
```

`/v1/me` 走的是「轻鉴权」：只验密钥，不占限速配额、不判余额——不然客户余额一耗尽就再也查不到自己欠多少。`GET /v1/models` 同理：列清单不算一次调用，否则「先查模型再发请求」的 SDK 会把自己限速掉。

限速状态直接写在响应头里，客户不用猜：

| 响应头 | 含义 |
| --- | --- |
| `x-ratelimit-limit` | 这把密钥每分钟的上限（0 表示不限，此时三个头都不发） |
| `x-ratelimit-remaining` | 本分钟还剩几次 |
| `x-ratelimit-reset` | 还有几秒恢复（按窗口里最早那次调用过期算，不是固定 60） |
| `retry-after` | 仅 429：建议等几秒再试 |

价格也按密钥返回，客户看到的和实际扣的一致：`/v1/models` 每个模型带 `input_credits_per_m` / `output_credits_per_m`，`/v1/me` 的 `pricing` 是这把密钥的价（`pricing_default` 才是店铺默认价）。给某把密钥单独设过价时，这两处都会体现。

流水按行追加，不重写整个文件：`sale-ledger.jsonl` 每行一条 `{at, keyId, label, model, promptTokens, completionTokens, credits, balance, stream}`，客户拿它对自己的账，你拿它对总额。计数被限速或进程被杀也不会丢这笔账——记账永远先写盘，再返回响应。流式调用同样计费，只是把结算放在流的末尾——那时响应头已经发出去了，所以流式请求拿不到 `x-sale-credits`，需要用 `/v1/models` 或面板看累计值。

写满 8 MB 就轮转成 `sale-ledger-20261209-120248.jsonl`（按时间命名，保留最近 12 个），面板的流水、日报、CSV 导出会自动跨段读，不需要你手工拼接。不轮转的话，一天几万次调用就能把这个文件堆到几百 MB，每次刷新面板都要整读一遍。

给客户对账用「对账单」，不用手工加数字：

```
面板 → 售卖 → 密钥行上的「对账单」
```

它把这个密钥的累计充值、累计消耗、调用次数、tokens、首次/最近调用时间、未用完的周期额度与日额度，加上最近 20 笔收款和最近 10 次调用，拼成一段 Markdown。累计消耗是按流水现算的，和余额扣减同源，客户自己加一遍也对得上。

客户也能自己拉同一份，不用来问你：

```bash
curl -s http://127.0.0.1:8890/v1/statement -H 'Authorization: Bearer sk-…'   # text/markdown
# 或者浏览器打开 http://127.0.0.1:8890/account 粘密钥，点「对账单」
```

`/v1/statement` 与面板用的是同一个生成函数，所以两边数字必然一致；它和 `/v1/me` 一样是软鉴权——余额扣成负数也能看，不然客户看不到账单就无法知道为什么调不通。

探活：`GET /health`（售卖端口，免密钥）返回 `{ok, status, models:{total,ready}, inflight, uptime_seconds}`。没有一个模型在跑时 `status` 是 `degraded` 但仍 200 —— 反代据此判断「代理活着、模型没起」，而不是整站挂掉的 502。响应里没有任何密钥或哈希。

落地页：`GET /`（售卖端口）就是给客户看的那一页——Base URL、curl、在售模型与单价、免费试用入口、`/account` 自助查余额、服务说明（串行处理、并发上限、断线不计费）和一张错误码表。客户不需要读仓库就知道能做什么、花多少钱、为什么被拒。

### 启动失败时，直接说是哪一层

llama-server 起不来时日志动辄几千行，插件现在会读末尾自己判断，把「exit code 1」翻成一句能动手的话：

| 日志里的痕迹 | 面板上看到的 |
| --- | --- |
| `unknown argument: --reasoning` | 这个 llama-server 不认识插件给的参数（多半是版本太旧）… |
| `address already in use` | 端口被别人占了（常见于上次残留的 llama-server）… |
| `ggml_vulkan` / `no CUDA devices` | GPU 后端初始化失败：换一个 backend，或先确认驱动… |
| `failed to allocate` | 显存或内存不够：把上下文调小、KV 换成 q4_0… |
| `unknown model architecture` | 模型文件读不了：可能下坏了… |

判不出来的失败不会瞎猜，仍然只给原始错误和日志路径。

### 自检一次：别等客户投诉才知道坏了

「售卖」标签里有一个「自检一次」按钮。它不发空请求、也不看配置，而是**用一把临时密钥真的走一遍客户的路**：

```
✓ 售卖端口 · 端口 8090
✓ 模型在跑 · Qwen3-1.7B-Q4_K_M
✓ 发一把临时密钥 · sk-1AokU-Z…（余额 1 积分，用完即删）
✓ 真实调用 · HTTP 200 · 349 ms · 首字节 349 ms · 心跳 0 次
✓ 流式内容 · 收到 SSE 数据帧
✓ 计费 · 调用 1 次 · 扣 0.000049 积分 · 余 0.999951
✓ 流水 · 5→7 tokens · local/…
```

跑完临时密钥自动删除，余额也随密钥一起消失。台账里会留一行 `自检（可删）`，方便你看金额对不对——它算进当日累计，但只有零点几个积分。

哪一步红了就是哪一层坏了：端口红=没开售卖；模型红=没启动；调用红=端口/密钥/上游有问题；计费或流水红=记账链路断了。

### 面板上的「最近 60 秒」

卖家最常问的一句话是「现在有没有人在用」。台账是事后账本，翻起来太慢，所以面板顶部多了一行：

```
最近 60 秒 · 峰值 3 次/秒 · 在途 1 ← ▁▁▂▅█▅▂▁▁▁
```

按秒分桶，只统计**计过费**的调用（报错不算流量）；「在途」是此刻还挂着的请求数。一秒一次刷新，够看突发，又不至于把宿主刷爆。

### 慢模型别被反代掐断（SSE 心跳）

本机小模型的首 token 可能要几十秒。反代（nginx / pingap / Caddy）默认空闲几十秒就断，客户看到的是「连接被重置」，而不是报错。
插件默认每 15 秒往流式响应里补一个心跳，直到第一个 token 到达：

```
: keep-alive
```

这是合法 SSE 注释帧，所有客户端都会忽略它，但足以让反代认为连接是活的。代价只有一个：时间精度差的旧客户端可能把它渲染成空行（不影响内容）。

要关掉就设 `saleHeartbeatMs: 0`；网络好、模型快的场景不需要它。

注意：心跳只解决「静默被掐」，不解决「模型太慢」——反代的读超时仍要大于模型最长生成时间（见 `docs/PUBLIC-SALE.md`）。

### 按需启动：客户点一个停着的模型

模型没启动的时候，`/v1/models` 照样列出它（`ready: false`），但直接调用会拿到 `503 no_model_running`。卖家不在电脑前，客户就得等——所以有了按需启动：

```
面板 → 售卖 → [开启按需启动]
```

打开后，客户对着一个已登记但没在跑的模型发请求，插件会先把它加载起来（等 `/health` 就绪，沿用 `startupTimeoutMs`），再转发这一次调用。三个约束是有意为之：

| 情形 | 行为 |
| --- | --- |
| 模型没登记 | `404 model_not_found`（打错名字就是打错名字） |
| 显卡已被别的模型占着 | `503 gpu_busy`，不踢掉别人的流 |
| 两个客户同时点同一个冷模型 | 只加载一次，两个请求等同一个 Promise |

显卡被占着就拒绝而不是抢占，是因为 `start` 会停掉在跑的模型来腾地方——那是给人点按钮设计的；放到售卖链路上，等于一个陌生人的请求掐断另一个陌生人正在看的回答。

### 空闲让位：一张卡，多个模型都能接客

只有一张卡却想上架好几个模型时，`gpu_busy` 会让一半商品永远点不动。打开空闲让位，被占的模型只要「安静」够久就允许换下：

```
面板 → 售卖 → [空闲让位] 填秒数（例如 300）→ [保存让位阈值]
```

| 阈值 | 行为 |
| --- | --- |
| `0`（默认） | 永不换下：老行为，任何人请求另一个模型都拿 `503 gpu_busy` |
| `300` | 占卡的模型距上次计费调用（或加载完成）已过 300 秒 → 停掉它、加载请求的那个；没到 300 秒仍返回 `503 gpu_busy`，文案里写明还差多久 |

「安静」只看最后一次**已结算**的调用时间，所以正在流式返回的对话不会被换掉——那一次结算发生在最后一个 token 之后。被换下的模型不会自动拉起，下次有人点它再加载。

上游 401 也不再原样透传：llama-server 只认插件自己持有的密钥，那把密钥对不上是卖家侧配置问题，客户看到的是 `502 upstream_auth`「不是你的密钥问题」。

可用模型：新建密钥时的「可用模型」框接受精确名（`local/m_abc`）和通配符（`local/*`、`qwen3*`、`*`），留空等于全部。写错的名字不会让密钥变成「什么都能调」也不是「什么都调不了」——它只会让每一次调用拿到 `403 model_not_allowed`，`/v1/models` 会把那把密钥能调的清单列给你对照。
并发：一把密钥默认不限在途请求，但本机 llama-server 同一时刻只处理一个请求——客户的批处理会把别人的对话堵在队列里。给密钥设 `并发 1`（面板新建时的「并发」框），第二个同时到达的请求直接拿 `429 too_many_inflight` 并带 `retry-after: 5`，第一个不受影响。槽位在响应 `close` 时释放，客户中途挂断也会释放。

备份：面板「售卖 → 备份全部数据」下载一个 JSON，包含密钥（sha256 哈希、不含明文）、余额、收款记录、价格、试用设置和全部流水。换机器时它是唯一能带走的东西，也是最省事的账本留档。

恢复：面板「售卖 → 导入备份」把那份 JSON 贴回去——只补密钥、收款记录、价格与试用设置，模型和流水不动；已存在的密钥保留当前余额（文件比备份新），同哈希不会重复添加，重复导入是安全的。客户拿到的那把密钥在恢复后立刻又能用，因为恢复的是哈希，明文从来没进过备份。

有效期：新建密钥时填「有效期（天）」，空着就是永久；密钥行显示「剩 N 天 / 已过期」，可一键「续 30 天」或改回「永久」。到期后调用返回 `403 key_expired`（余额、`/v1/me`、`/v1/statement`、`/account` 仍然可看），余额不被清理——续期立刻恢复，适合卖月卡。试用券默认 7 天（`saleTrialDays`），到期与用完余额都会失效。

该联系谁：售卖标签里一行清单，按紧急程度列出「余额用完 / 已到期 / 额度用完 / 3 天内到期 / 余额偏低 / 两周没调用 / 建好还没用过」的客户，每条附一句可以直接粘进微信的话（「复制文案」）和「续 30 天」。每把密钥只报一个主要原因，不用自己对着流水找人。
催单：未付款超过 24 小时的 `/buy` 订单自动排到「该联系谁」最前面（下单未付款），附一句催单话术和「取消订单」；付过款的订单不会出现——它已经变成一把密钥了。
简报：售卖标签最上面一段「今天 N 次调用 · tokens · 积分 / 待确认订单 / 要联系谁 / 今天花得最多」，点「复制简报」粘到自己的备忘或群里；数字全部来自流水与订单表，不手工填。

```bash
curl -si http://127.0.0.1:8890/v1/chat/completions -H 'Authorization: Bearer sk-…' \
  -H 'content-type: application/json' -d '{"model":"local/m_x","messages":[{"role":"user","content":"hi"}]}' \
  | grep -i x-sale
# x-sale-credits: 0.000049
# x-sale-balance: 0.999951
```

配置：

```yaml
- id: dsh-local-models
  config:
    salePort: 8890
```
## 旧版 llama-server：自动去掉不认识的参数

插件给 llama-server 的参数里有几项是「有更好、没有也能跑」的：`--flash-attn`、`--cache-type-k/-v q4_0`、`--reasoning off`、`--jinja`。旧构建遇到不认识的就打一行 `error: unknown argument` 然后退出，面板上只剩一个不会动的按钮。

现在启动会自动降级：

- 从日志里读出被拒的那个参数（`unknown argument: --reasoning`），**只去掉它那一组**，再起一次，最多 6 次
- 只丢思考开关的构建不会连 flash attention 和 q4_0 缓存一起丢（后两个是实测 20%~40% 的速度差）
- 启动成功后面板提示「这个 llama-server 不认识 --reasoning，已去掉后启动」，`status` 的 `running[].dropped` 与 `/local-models/api` 的 `start` 返回值也带 `dropped`
- 模型、上下文、端口这些必需参数永远不在可丢名单里，日志没报参数问题时不做任何重试

比升级二进制更省事，也比让用户去读三千行 ggml 日志更靠谱。想让所有参数都生效，仍然推荐面板里的「下载运行时」装内置的 b13070。
## 从零开店：一条命令

一台没装 llama-server、没有任何模型的机器，到能收钱：

```bash
node tools/serve-sale.mjs \
  --store ~/.dsh-sale/local-models \
  --port 8890 \
  --ensure-runtime \
  --download qwen3-0.6b \
  --start qwen3-0.6b \
  --enable \
  --public-url https://api.example.com/v1 \
  --key demo --credits 5
```

三个「补缺」开关，缺什么补什么：

- `--ensure-runtime`：找不到 llama-server 就按本机后端（metal / cuda / vulkan / rocm / cpu）下载内置版本到 `<store>/bin`，装完就地跑 `--version` 验证
- `--download <别名>`：从内置 23 条目录挑一个，走国内镜像；文件已经在就跳过，不会重复下 400 MB
- `--start` 接受目录别名（`qwen3-0.6b`），不必去 `models.json` 里抄 `m_` 开头的 id

最后打印客户能直接用的 base URL（本机所有网卡都列出来）、密钥与可售模型；密钥只显示一次。

实测（AMD 780M + Vulkan）：装运行时约 12 秒、下 Qwen3-0.6B（396 MB）约 4 分钟、启动约 2 秒；之后 `curl /v1/models`、`/v1/chat/completions`、`/v1/me` 全通，响应头带 `x-sale-credits`。

在已有存储上重跑只会做还缺的那几步，可以放心写进 systemd 的 `ExecStart`。
## 推荐参数是怎么算的

不是查表，是按你的显卡和文件实际声明的结构算出来的：

```
KV 字节/token = 有KV的层数 × KV头数 × (key维度 + value维度) × 每元素字节
```

关键细节：

- **有 KV 的层数不等于总层数**。混合架构（如 `full_attention_interval: 4`）只有 1/4 的层存 KV，按总层数算会高估 4 倍
- **head 维度取 `attention.key_length`**，不能用 `embedding_length / head_count`，后者在很多模型上不是整数
- **预留显存是标定值不是百分比**。桌面占用不随显卡大小变，用百分比会让小卡白白少一档上下文

实测数据见 [docs/DETAIL.md](docs/DETAIL.md)。

## 已知限制

- **显存探测是估算**。`nvidia-smi` / `rocm-smi` / 系统内存三条路都用「总量−已用」当预算，同一台机器会随桌面负载浮动几百 MB；不准时用 `vramOverrideMiB` 覆盖
- **一次只能跑一个模型**。显存装不下两个时启动新的会自动停掉旧的
- **推理等级影响很弱**。档位确实传到了模型，但多数模板只把它当一句软提示，模型未必遵守
- **关闭思考要重启**。`--reasoning` 是启动参数，改不了运行中的进程
- **不能续传任意来源**。`downloadFile` 按 HF 仓库/文件名拼镜像 URL，直链下载请走 `install.sh --model-url`

## 目录结构

```
index.js                   Host：进程托管、GGUF 解析、推荐引擎、配置注册
client.js                  界面：面板、预检、模型弹窗内的行
gguf.js                    GGUF 文件头解析（只读元数据，不碰张量）
install.sh                 跨平台一键安装（llama-server + 插件 + 配置 + 模型）
tools/connect-relay.mjs    把任意 OpenAI 兼容端点写成 provider（默认 dev.lain42.top/relay）
tools/bench.mjs            启动模型并测 prompt / 生成速度
tools/goal-loop.mjs        goal 模式最小闭环（生成 → 校验 → 回灌）
cordis.patch.yml           插件行与默认配置
docs/DETAIL.md             实测数据与设计决策
```

## 安全

- HTTP 桥只接受回环来源，要求自定义请求头 + JSON content-type，跨站请求会被 CORS 预检拦住
- 局域网访问默认关闭；开启时自动生成 `sk-` 密钥，由 llama-server 校验 `Authorization`
- 密钥完整值只在生成时显示一次，之后只显示末四位

## 许可证

MIT

### 出问题怎么办：面板里的「诊断」

「已安装」标签顶部有一个 `诊断` 按钮。点一下生成一份可以直接粘贴给维护者的报告：

- 平台、架构、Node 版本、模型目录
- `llama-server` 的最终解析路径（找不到时说明查找过的四个位置）
- 硬件探测结果：名称、预算 MiB、后端（vulkan / rocm / cpu / metal）
- 是否能接入模型选择器、售卖代理是否开启
- 每个模型：运行中/已停止、端口、启动参数（ctx / kv / 层数 / 思考开关）、注册失败原因
- 每个模型的 `server-<id>.log` 尾部 60 行（按 256 KB 截断，一周的日志也不会撑爆粘贴框）

报告里不含任何密钥明文（模型的 `apiKey` 只以 `hasKey` 布尔出现）。面板上「复制」直接进剪贴板。

报告末尾有一段「下一步」，按报告本身的状态给建议，而不是一篇通用 FAQ：

- 没找到 `llama-server` → 点「下载运行时」或 `bash install.sh`；Windows 额外说明没有 PowerShell 时怎么手动解压 zip
- Linux 启动报缺库 → 装 `libvulkan1` / `mesa-vulkan-drivers`，或 `ldd llama-server | grep not.found`
- 没有模型 / 模型全停 → 去市场挑最小那个，或点卡片上的「启动」
- 后端落在 `cpu`（非 macOS）→ 有独显就把 `backend` 改成 `cuda` / `vulkan`
- 预算 < 2048 MiB → 上下文降到 8192、KV 用 q4_0
- 一切正常 → 只写一行「没有发现明显问题」，不硬凑建议

报告可以「复制」，也可以「下载 .md」（浏览器下载，文件名带日期），贴到 issue 或聊天工具都不会被折行吃掉。

### 下载失败怎么办

面板不再只说「下载失败」：每个失败的镜像单独列出来，附上它给的状态码。

```text
HTTP 502
镜像尝试：hf-mirror.com → HTTP 403；modelscope.cn → HTTP 502
[ 换个镜像重试 ]
```

- 「换个镜像重试」会从下一个镜像开始，`.part` 保持不变，已下载的部分继续用。
- 体积不符（`期望 396705472，实得 12345`）通常是被镜像挡了、返回了 HTML 页面——换镜像或稍后重试。
- 磁盘不够时压根不会发起请求：先按 `statfs` 算可用空间，并要求 10% 余量（`.part` 与最终文件会短暂共存）。报错形如 `磁盘空间不足：需要约 416 MiB，可用 121390 MiB`（后者是真实数值）。
