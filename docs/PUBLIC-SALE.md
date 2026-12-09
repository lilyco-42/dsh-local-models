# 把售卖端口暴露到公网

插件里的「售卖」代理默认在 `0.0.0.0:<salePort>` 上讲**明文 http**。客户从公网调用要么过一层
TLS 终止（反代），要么让插件自己持证书（见下面「不挂反代也能 HTTPS」）。这一页给三种反代做法，
都是「反代 → 本机 salePort」的同一件事。

## 不挂反代也能 HTTPS

没有域名、没有 nginx 的机器（比如只在局域网卖）可以直接把证书交给插件：

```yaml
salePort: 8890
saleTlsCert: /home/me/certs/fullchain.pem
saleTlsKey: /home/me/certs/privkey.pem
```

重启后 `sale.urls` 会变成 `https://…`，面板里的接入说明也跟着换 scheme。
证书读不到时**不会静默退回明文**：`sale.tls` 为 `false`、`sale.tlsError` 说明原因，面板上能看到。

三种反代做的另外四件事（透传 `Authorization`、关缓冲、放长读超时、放大请求体）插件自己在
`saleTimeoutMs` / `saleMaxBodyMb` 里也有默认值，但挂在反代后面时仍以反代配置为准。

## 先把地址填对

反代生效后，在面板「售卖」标签的「对外地址」填真实入口，例如
`https://api.example.com/v1`。

这个值只影响两件事：

1. 面板生成的「客户接入说明」里印哪个 `BASE_URL`；
2. `GET /v1/me` 与落地页展示的地址。

**它不改变监听地址**——插件仍然只听 `salePort`，监听面越小越好。

## 反代的四条硬要求

| 要求 | 为什么 |
| --- | --- |
| 透传 `Authorization` | 客户密钥就是 `Bearer sk-...`，被吞掉会全部 401 |
| 关闭响应缓冲 | 流式（SSE）否则会攒到最后一次性吐出，客户以为卡死 |
| 读超时 ≥ 300s | 本地 7B 首 token 可能要几十秒，默认 60s 会被反代掐断 |
| 请求体上限 ≥ 32 MB | 长上下文请求体不小；默认 1 MB 会 413 |

## nginx

```nginx
server {
    listen 443 ssl http2;
    server_name api.example.com;

    ssl_certificate     /etc/letsencrypt/live/api.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;

    client_max_body_size 32m;

    location /v1/ {
        proxy_pass http://127.0.0.1:8890;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Authorization $http_authorization;
        proxy_buffering off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
```

## Caddy

```caddyfile
api.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:8890 {
        flush_interval -1
        transport http {
            read_timeout 300s
            write_timeout 300s
        }
    }
}
```

`flush_interval -1` 就是关缓冲；Caddy 默认自动签证书，最省事。

## pingap

```toml
[upstreams.local_sale]
addrs = ["127.0.0.1:8890"]

[locations.sale_api]
path = "/sale/"
host = "api.example.com"
rewrite = "^/sale(/.*)$ $1"
upstream = "local_sale"
client_max_body_size = "32mb"
weight = 10010
```

`rewrite` 去掉前缀是必须的：OpenAI SDK 会把 `base_url` 直接和 `/chat/completions` 拼起来，
不会替你保留 `/sale`。前缀只出现在客户看到的 `BASE_URL=https://api.example.com/sale/v1`。

## 验证

```bash
# 1) 没有密钥必须 401（说明反代通了、鉴权没被绕过）
curl -s -o /dev/null -w '%{http_code}\n' https://api.example.com/v1/models

# 2) 带密钥必须 200 且能看到 local/ 前缀的模型
curl -s https://api.example.com/v1/models -H 'authorization: Bearer sk-客户密钥' | head -c 200

# 3) 真跑一次，并确认计费响应头在不在
curl -s -D - -o /dev/null https://api.example.com/v1/chat/completions \
  -H 'authorization: Bearer sk-客户密钥' -H 'content-type: application/json' \
  -d '{"model":"local/qwen3-1.7b-q4_k_m","messages":[{"role":"user","content":"hi"}]}' \
  | grep -i x-sale

# 4) 流式没被缓冲：应逐块出现，而不是最后一次性吐出
curl -N https://api.example.com/v1/chat/completions \
  -H 'authorization: Bearer sk-客户密钥' -H 'content-type: application/json' \
  -d '{"model":"local/qwen3-1.7b-q4_k_m","stream":true,"messages":[{"role":"user","content":"数到二十"}]}'
```

## 可售清单

`GET /v1/models` 返回的**不是你正在跑的模型，而是这个密钥可售的模型**：

```json
{ "object": "list", "data": [
  { "id": "local/m_3902…", "object": "model", "owned_by": "local-models", "ready": true, "name": "Qwen3-1.7B-Q4_K_M.gguf" },
  { "id": "local/m_ab8c…", "object": "model", "owned_by": "local-models", "ready": false, "name": "Qwen3-4B-Q4_K_M.gguf" }
] }
```

`ready: false` 表示模型已登记但没启动——客户能看到「有这个东西」，调用会拿到 404 `model_not_found`。
这样卖家不用为了让人看见清单而常驻两个模型。

密钥白名单（`models` 字段，支持 glob）先过滤，所以不同客户看到的清单可以不一样。

## 安全边界

- **密钥只在自己机器上比对**：反代只是搬运，插件用 `timingSafeEqual` 比 hash，明文不落盘。
- **不要给反代加 Basic Auth 之外的共享口令**：客户拿的是每客户一把 `sk-`，共享口令会让人以为密钥可外借。
- **公网暴露后 rpm 就是你的第一道闸**：给每把密钥设 `rpm`，否则一个客户就能把本地 GPU 占满。
- **`/v1/me` 可以用来越权探测**：它只返回调用者自己的密钥信息，不要在前面再套一层「列出所有密钥」的管理接口。
- **管理台不跟着暴露**：面板走 DSH 自己的界面，没有 HTTP 管理端口，别自己加一个。

## 已知限制

- 插件只讲 http，**TLS 必须在反代做**；直连 `https://<ip>:8890` 会得到 `ERR_CONNECTION_CLOSED`（浏览器报 `-100`），因为那一端根本不是 TLS。
- 没有内置限流之外的防护（没有 IP 黑名单、没有验证码）；被刷就换密钥、调低 `rpm`。
- 没有审计日志导出接口，流水在 `<模型目录>/sale-ledger.jsonl`，面板可导出 CSV。

## 无 GUI 的售卖节点（headless）

插件原本只活在桌面应用里：面板点「开放售卖」，窗口关掉它就没了。开店不该依赖一个窗口，所以仓库带了一个最小宿主：

```bash
node tools/serve-sale.mjs \
  --store ~/.dsh-sale/local-models \
  --port 8890 \
  --server-exe /opt/llama.cpp/build/bin/llama-server \
  --public-url https://api.example.com/v1 \
  --enable --start m_sale_qwen3_17b
```

它做的事就是应用做的那些：解析 GGUF、算推荐参数、spawn `llama-server`、把 `/v1/*` 转给它、按密钥计费。没有 slots、没有面板、没有浏览器，所以可以放进 systemd。

- `--store` 指向**独立的模型目录**（不是桌面应用那个）：两边端口会打架，共用一份 `models.json` 也会互相覆盖。复制一份、改端口、把手上的 GGUF 软链过去即可。
- `--public-url` 是发给客户的 Base URL。挂在反代后面时没有它，落地页会印出 `127.0.0.1:8890/v1`，客户复制粘贴必然失败。
- `--key <label>` 只用于第一次开张：签发并把明文打到 stdout（也进 journal），之后从面板或再跑一次拿新密钥。
- 仓库自带 `deploy/dsh-local-model-sale.service`，`cp` 到 `~/.config/systemd/user/` 后 `systemctl --user enable --now dsh-local-model-sale`。

- `--trial` 打开自助试用：陌生人 `POST /v1/trial {"email":"…"}` 就能领一把密钥（每邮箱一次、每地址一天一次），落地页会多出「免费试用」段。`--trial-credits` / `--trial-daily` / `--trial-rpm` 决定送多少分、日上限与每分钟次数（默认 0.5 / 0.1 / 5）。
- `--buy` 打开自助购买：`/buy` 列套餐、下单、查单，落地页会多出「买更多积分」段。`--buy-note` 是付款方式（会印在 `/buy`、落地页和 `/v1/buy` 的 `pay` 字段里），`--plans 10:1,50:5,200:20` 是「积分:元」套餐表。没有 `--buy` 时 `/buy` 显示「暂未开放购买」而不是一个填完才报错的表单。
- 两个开关都关的节点只能靠自己发密钥；都开的节点对陌生人是完整闭环：落地页 → 领试用 → 调用 → 余额见底 → `/buy` 下单 → 卖家确认收款 → 页面上取密钥。本机实测：试用 0.2 积分打一轮对话后剩 0.19868，重复邮箱 409 `trial_email_used`，同一地址换邮箱 429 `trial_ip_used`；下单 10 积分/1 元拿到 `ORDMXG72UI6-KADL`（pending），查单 200。

## 真实配置：pingap 的 `/sale/` 前缀

这台机器上跑通的配置（`/etc/pingap.toml`，`--autoreload` 生效后无需重启）：

```toml
[upstreams.local_sale_backend]
addrs = ["10.126.126.2:8890"]

[locations.local_sale_api]
client_max_body_size = "32mb"
enable_reverse_proxy_headers = true
host = "dev.lain42.top"
path = "/sale/"
rewrite = "^/sale(/.*)$ $1"
upstream = "local_sale_backend"
weight = 10020
```

三处容易踩：

1. **`weight` 必须高于同 host 的兜底 location**（这里兜底是 `path = "/"`、`weight = 9999`）：pingap 同 host 下按 weight 选，不按路径长度。
2. **`rewrite` 去掉前缀**。OpenAI 客户端只会把 base_url 和 `/chat/completions` 拼起来，客户填 `https://host/sale/v1` 之后请求的是 `/sale/v1/chat/completions`；插件只认 `/v1/...`。
3. **`client_max_body_size` 放到 ≥ 32 MB**，与插件的 `saleMaxBodyMb` 对齐；否则大 prompt 会先被反代 413，客户看到的是反代的错误页而不是 JSON 错误码。

## 公网验收（实测）

```
$ curl -s https://dev.lain42.top/sale/v1/models -H "Authorization: Bearer sk-…"
{"object":"list","data":[{"id":"local/m_sale_qwen3_17b",…,"input_credits_per_m":1.5,"output_credits_per_m":6},…]}

$ curl -s -D- https://dev.lain42.top/sale/v1/chat/completions -H "Authorization: Bearer sk-…" -d '{…}'
HTTP/2 200
…  usage: prompt 14 / completion 40 · predicted_per_second 45.3

$ curl -s https://dev.lain42.top/sale/v1/me -H "Authorization: Bearer sk-…"
{"label":"公网验证","credits":4.998605,"requests":1,…}
```

`/sale/v1/statement` 返回 Markdown 对账单，`/sale/` 是落地页（Base URL 已是 `https://dev.lain42.top/sale/v1`）。反代只搬字节，计费与鉴权仍在插件里：密钥按 sha256 比对本机，明文不落盘。

## 卖家收工：不登面板也能确认收款

常驻节点没有管理界面——它只对陌生人讲 OpenAI 协议，卖家侧的操作都在命令行里。三条命令覆盖收款的整个尾巴：

```bash
node tools/serve-sale.mjs --store ~/.dsh-sale/local-models --orders            # 待确认/已付/已取消/已过期
node tools/serve-sale.mjs --store ~/.dsh-sale/local-models --confirm <订单号> # 确认收款，密钥生成
node tools/serve-sale.mjs --store ~/.dsh-sale/local-models --cancel  <订单号> # 关闭未付款订单
```

`--confirm` 只改订单状态并生成密钥，**不把密钥打印在任何地方**：客户自己到 `/v1/buy` 用订单号 + 邮箱取，页面只显示一次，之后查询会得到「已经显示过了」。这样卖家不需要经手明文密钥，日志里也不会留下它。

### 两个进程共用一个 store 时不能互相踩

命令行进程也是同一份插件代码，启动时会跑一遍孤儿回收。它的判据曾经是「pid 还活着 + 命令行里有 llama-server 和模型路径」——在单实例场景下没错，但命令行进程看到常驻节点正在服务的模型也长得一模一样，于是会把店里的模型杀掉（实测：确认收款后 3 秒，客户拿到密钥却收到 `503 no_model_running`）。

现在 `runtime` 记录里多一个 `ownerPid`：只有**主人进程已经不在**时才当作孤儿回收；主人还活着就放手，哪怕 pid、端口、命令行全都对得上。代价是宿主进程崩溃后如果 pid 被无关进程复用，那个模型会一直占着端口——比误杀正在营业的模型可接受得多，`--force` 或重启节点即可收拾。

### 计费头的名字

插件写的是 `x-sale-credits` / `x-sale-balance`（本轮之前文档写成 `x-lain42-*`，是另一套自营网关的名字）。现在两套都出现在 `access-control-expose-headers` 里，落地页与 `/try` 也改成实际名字——照文档写代码的客户不会读到一个永远拿不到的响应头。
## 新订单推送到手机

客户在 `/buy` 下单后，卖家不必盯着面板、也不必定时跑 `--orders`：填一次通知地址，插件会自己 POST 过去。

面板「售卖」标签 →「新订单通知」输入框 →「发一条测试」；或者命令行：

```bash
node tools/serve-sale.mjs \
  --store ~/.dsh-sale/local-models \
  --notify https://ntfy.sh/lain42-orders \
  --notify-format text --notify-test
```

- `--notify <url>`：任意 http(s) 端点。ntfy.sh、Bark、Server酱、自己的小脚本都行。
- `--notify-format json|text`：`json` 给程序（`{"event":"order.created","order":{…},"confirm":"--confirm ORD…"}`），`text` 给手机（一行中文）。
- `--notify-test`：发一条 `TEST-0000` 样单；发不出去时命令退出码 2，可以直接写进部署脚本。
- 单次尝试、6 秒超时、`void` 发出：通知挂了订单照样成功，客户不会因为你的 webhook 超时看到报错。
- 载荷里没有密钥、没有余额；邮箱已打码（`bu***@example.com`）——通知常常经过第三方服务器。

实测（本地 receiver）：

```text
json  content-type: application/json
      {"event":"order.created","order":{"id":"ORDMXG7N9GC-HHIW","credits":10,"yuan":1,"email":"bu***@example.com",…},"pay":"微信转账","confirm":"--confirm ORDMXG7N9GC-HHIW"}
text  content-type: text/plain; charset=utf-8
      新订单 ORDMXG7NC7W-MD4T · 10 积分 / ¥1 | 邮箱：bu***@example.com | 付款方式：微信转账 | 确认收款：--confirm ORDMXG7NC7W-MD4T
test  test notification sent: HTTP 200 32ms（退出码 0）
```

## 从空机器到开店（实测）

```bash
node tools/serve-sale.mjs \
  --store ~/.dsh-sale/local-models --port 8890 \
  --ensure-runtime --download qwen3-0.6b --start qwen3-0.6b \
  --enable --public-url https://api.example.com/v1 --key demo --credits 5
```

`--ensure-runtime` 会按本机后端选资产（AMD 走 `bin-ubuntu-vulkan-x64`，NVIDIA 走 `bin-ubuntu-cuda-<版本>-x64`），装到 `<store>/bin/llama-server`——正好是插件 `resolveServerExe` 的托管路径，所以面板与 headless 节点共用同一份二进制。

验收（本机实测，2026-12-09）：

```
llama-server installed: …/bin/llama-server  version: 1.1.1-dev (build 13070)
model ready: qwen3-0.6b                      396705472 字节，与目录表一致
start http://127.0.0.1:8204/v1
key (shown once): sk-…
GET  /health               → {"status":"ok","models":{"total":1,"ready":1}}
GET  /v1/models (带 key)    → 1 个模型，1.5 / 6 积分每百万
POST /v1/chat/completions  → 200，x-sale-credits: 0.001025，x-sale-balance: 4.998975
GET  /v1/me                → requests 1，last_cost 0.001025
GET  / (不带 key)           → 401 missing_key
```

重跑是幂等的：运行时与模型都在时直接跳过，可以放进 systemd 的 `ExecStart`。## 开张前自检：`--smoke`

面板里有一个「自检一次」按钮，终端里对应的是：

```bash
node tools/serve-sale.mjs --store ~/.dsh-sale/local-models --port 8890 \
  --server-exe ~/.dsh-sale/local-models/bin/llama-server --start m_sale_qwen3_17b --smoke
```

```text
ok   售卖端口 - 端口 8890
ok   模型在跑 - Qwen3-1.7B-Q4_K_M.gguf
ok   发一把临时密钥 - sk-…（余额 1 积分，用完即删）
ok   真实调用 - HTTP 200 · 812 ms · 首字节 812 ms · 心跳 0 次
ok   流式内容 - 收到 SSE 数据帧
ok   计费 - 调用 1 次 · 扣 0.001395 积分 · 余 0.998605
ok   流水 - 5→7 tokens · local/m_sale_qwen3_17b
```

任一步 `FAIL` 退出码 1——可以直接接进 systemd timer 或监控脚本；成功退出 0，不会留下临时密钥。
