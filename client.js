window.__ModuleLoader__.load({
  id: 'dsh-local-models',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const API = '/local-models/api'
    const PANEL_ID = 'local-models'
    // ---- locale -------------------------------------------------------

    // The host exposes `locale.register(namespace, { zh, en })` to every client
    // plugin; without it the panel is Chinese-only for everyone. `t` starts as
    // an identity function so the module stays usable when the service is not
    // there (older host, unit tests) — every call site repeats its Chinese
    // string as the fallback for exactly that reason.
    const NS = 'local-models'
    const START_HINTS = {
      zh: {
        args: '这个 llama-server 不认识插件给的参数（多半是版本太旧）。更新运行时后重试，或在配置里删掉不支持的字段。',
        port_busy: '端口被别的程序占了。停掉占用它的程序，或把 portStart 换一个区间。',
        backend: '显卡后端初始化失败。装好驱动与运行时（Vulkan/CUDA/ROCm），或把 backend 改成 cpu。',
        memory: '显存或内存不够。把上下文调小、KV 换成 q4_0，或换更小的量化。',
        model: '这个 GGUF 加载不了：文件不完整，或架构不受这个 llama-server 支持。',
      },
      en: {
        args: 'This llama-server does not understand the arguments the plugin passed (it is probably too old). Update the runtime, or drop the unsupported field.',
        port_busy: 'The port is taken by another program. Stop it, or move portStart to a free range.',
        backend: 'The GPU backend failed to initialise. Install the driver and runtime (Vulkan/CUDA/ROCm), or set backend to cpu.',
        memory: 'Not enough VRAM or RAM. Lower the context, switch KV to q4_0, or use a smaller quantisation.',
        model: 'This GGUF will not load: the file is incomplete, or this llama-server does not support its architecture.',
      },
    }
    const DICTS = {
      zh: {
        'panel.label': '本地模型',
        'panel.title': '本地模型',
        'panel.subtitle': '管理本地模型：在市场里下载，或用「添加」选一个已有文件；也可以在「中转站」里接入云端接口。',
        'tab.installed': '已安装',
        'tab.market': '市场',
        'tab.relay': '中转站',
        'tab.sale': '售卖',
        'start.args': START_HINTS.zh.args,
        'start.port_busy': START_HINTS.zh.port_busy,
        'start.backend': START_HINTS.zh.backend,
        'start.memory': START_HINTS.zh.memory,
        'start.model': START_HINTS.zh.model,
        'empty.title': '还没有添加本地模型',
        'empty.add': '添加本地模型',
        'empty.loading': '读取中…',
        'empty.trial': '一键试用（自动装运行时 + 下载 Qwen3-0.6B + 启动）',
        'empty.trialBusy': '正在准备…',
        'empty.footnote': '选文件 → 读文件头 → 给出推荐参数 → 启动。',
        'runtime.missing': '还没有可用的 llama-server。已查找：插件配置 serverExe、环境变量 LLAMA_SERVER、<模型目录>/bin/llama-server、PATH。',
        'runtime.download': '下载运行时（约 40 MB）',
        'runtime.downloading': '下载中…',
        'runtime.done': '已安装 {what}',
        'runtime.failed': '安装失败：{error}',
        'runtime.cancelled': '已取消',
        'runtime.installError': '下载运行时失败',
        'card.start': '启动',
        'card.stop': '停止',
        'card.delete': '删除',
        'card.working': '处理中…',
        'card.running': '运行中 · {endpoint}  (pid {pid})',
        'card.arch': '架构 {arch}',
        'card.archUnknown': '架构 [—]',
        'card.noLaunch': '无法自动生成启动参数：{error}',
        'card.noProvider': '无法接入模型选择器：{error}',
        'card.context': '上下文窗口',
        'card.contextHint': '（显存够约 {max}K，模型原生 {native}K）',
        'notice.dropped': '这个 llama-server 不认识 {flags}，已去掉后启动。',
        'notice.started': '已启动并接入模型选择器（{endpoint}）。打开模型菜单即可选到它。',
        'notice.startedNoRegister': '已启动（{endpoint}），但自动接入失败：{error}。可在设置里手动添加这个地址。',
        'notice.savedRestart': '已保存，重启模型后生效',
        'diag.open': '诊断',
        'diag.hint': '导出环境、模型参数与日志尾部，方便贴给维护者',
        'diag.title': '诊断报告',
        'diag.copy': '复制',
        'diag.download': '下载 .md',
        'diag.close': '关闭',
        'browse.title': '选择位置',
        'browse.up': '上一级',
        'browse.drives': '盘符',
        'browse.home': '主目录',
        'browse.close': '关闭',
        'browse.loading': '读取中…',
        'browse.empty': '这里没有文件夹，也没有 .gguf 文件。',
        'role.chat': '对话模型',
        'role.projector': '视觉投影器',
        'role.embedding': '嵌入模型',
        'fits.all': '可以全量放显存',
        'fits.some': '放不下全部层',
        'fits.unknown': '无法估算',
        'field.arch': '架构',
        'field.size': '大小',
        'field.layers': '层数',
        'field.native': '原生上下文',
        'field.ctx': '推荐上下文',
        'field.kv': 'KV 类型',
        'field.modelKv': '模型 + KV',
        'hint.kvStride': '（每 {stride} 层 1 层有 KV，共 {layers} 层）',
        'hint.budget': '（{name}可用预算 {gb} GB，来源 {source}{backend}，另留 {reserve} MiB 给系统与计算缓冲区）',
        'proj.found': '发现的视觉投影器',
        'proj.mismatch': '  （维度不匹配）',
        'shards.found': '发现 {n} 个分片文件',
        'adapters.found': '发现 {n} 个 LoRA 适配器（需手动启用，不默认挂载）',
        'add.already': '这个模型已经在列表里了',
        'add.confirm': '确认后即可在列表里启动',
        'notice.saved': '已保存，重启模型后生效',
        'err.kNumber': '请输入大于 0 的数字（单位 K）',
        'diag.noClipboard': '浏览器没有剪贴板权限，请手动选中文本复制',
        'diag.copied': '诊断报告已复制',
        'diag.failed': '复制失败，请手动选中文本',
        'diag.downloaded': '诊断报告已下载',
        'provider.profile': '这个 profile 无法自动接入模型选择器：{error}。模型仍可通过卡片上的 /v1 地址直接调用。',
        'picker.custom': '自定义…',
        'toggle.on': '开启',
        'toggle.off': '关闭',
        'toggle.none': '无投影器',
        'lan.title': '局域网',
        'lan.on': '已开启',
        'lan.off': '仅本机',
        'lan.aria': '局域网访问',
        'notice.copied': '已复制到剪贴板',
        'sale.topupNote': '充值备注，例如 微信转账 30 元（下一笔充值会记上）',
        'sale.create': '新建密钥',
        'sale.noKeys': '还没有客户密钥。新建一把，把它发给对方就能按量调用。',
        'sale.balanceInline': ' · 余 {n}',
        'sale.unmeteredInline': ' · 不计量',
        'sale.recent': '最近调用（新→旧）',
        'market.cancel': '取消',
        'market.registered': '已在列表',
        'market.downloaded': '已下载 · 未登记',
        'market.submitting': '提交中…',
        'market.download': '下载',
        'market.attempts': '镜像尝试：{list}',
        'market.retry': '换个镜像重试',
        'market.cancelled': '已取消（再次下载会从断点续传）',
        'market.sizeUnknown': '体积未知',
        'market.loading': '正在读取模型目录…',
        'market.dest': '下载到 {dir}',
        'market.order': '镜像顺序：{hosts}',
        'market.searchPlaceholder': '搜索 Hugging Face 上的 GGUF 仓库，例如 qwen3 coder 14b',
        'market.sortDownloads': '下载最多',
        'market.sortLikes': '点赞最多',
        'market.sortUpdated': '最近更新',
        'market.searching': '搜索中…',
        'market.search': '搜索',
        'market.searchHint': '可以展开仓库看全部 .gguf 文件，挑一个量化版本单独下载。',
        'market.noResults': '没有匹配的 GGUF 仓库。',
        'market.readingFiles': '正在读取文件…',
        'market.noGguf': '这个仓库里没有 .gguf 文件',
        'market.builtin': '内置目录（离线可选）',
        'market.tooBig': '这个文件约 {size}，本机可用预算只有 {budget}，多半加载不起来（仍可下载，留给别的机器）',
        'catalog.tag.fast': '最快，用于验证链路',
        'catalog.tag.general': '通用小模型',
        'catalog.tag.starter': '推荐起步',
        'catalog.tag.mem8': '8 GB 内存可跑',
        'catalog.tag.mem16': '需 16 GB 内存',
        'catalog.tag.mem32': '需 32 GB 内存',
        'catalog.tag.moe': 'MoE，激活 3B',
        'catalog.tag.code': '写代码',
        'catalog.tag.reasoning': '带推理',
        'catalog.tag.multimodal': '多模态',
        'relay.verified': '验证通过：{model} → “{reply}”（{ms} ms{tokens}）',
        'relay.verifiedTokens': '，{n} tokens',
        'relay.verifyFailed': '模型表已写入，但验证失败：{error}',
        'relay.kept': '保留了旧配置里的 {fields}',
        'relay.listSep': '、',
        'relay.connected': '已接入 {models} 个模型（端点列出 {total} 条，跳过 {dropped} 条非对话模型）',
        'relay.provider': '供应商 {id} · {baseURL}',
        'relay.keyVar': '密钥变量 {name}{state}',
        'relay.keyStored': '（已写入凭据库）',
        'relay.keyReused': '（未填写，沿用已有凭据）',
        'relay.ready': '模型菜单里已经可以选了，不需要重启。',
        'relay.failed': '接入失败',
        'relay.intro': '把一个 OpenAI 兼容端点写成供应商：读它的 /models，过滤非对话模型，写入 llm-pi-ai，保存密钥，再打一次真实对话确认能用。',
        'relay.url': '地址',
        'relay.urlHint': '不带 /v1 也可以，插件会补上。',
        'relay.id': '供应商 id',
        'relay.idHint': '写进配置的键名；密钥变量自动取 <ID>_API_KEY。',
        'relay.key': '密钥',
        'relay.keyPlaceholder': '留空则沿用凭据库里已有的 <ID>_API_KEY',
        'relay.keyHint': '只写进凭据库，配置文件里只出现变量名。',
        'relay.busy': '正在接入…',
        'relay.connect': '接入',
        'sale.errEnable': '开启失败',
        'sale.errSave': '保存失败',
        'sale.buyOpen': '自助购买已开放：客户打开 /buy 下单',
        'sale.buyClosed': '自助购买已关闭',
        'sale.errConfirm': '确认失败',
        'sale.orderConfirmed': '订单 {id} 已确认，密钥等客户到 /buy 查询时显示一次',
        'sale.errCancel': '取消失败',
        'sale.orderCancelled': '订单 {id} 已取消',
        'sale.errTrial': '切换试用失败',
        'sale.errCreate': '创建失败',
        'sale.errRotate': '换密钥失败',
        'sale.rotated': '已换新密钥：{label} 的旧密钥立即失效，余额与用量不变。',
        'sale.unnamed': '未命名',
        'sale.errReset': '归零失败',
        'sale.errTopup': '充值失败',
        'sale.errPublic': '保存地址失败',
        'sale.errQueue': '设置失败',
        'sale.queueSet': '同时在途上限：{value}',
        'sale.unlimited': '不限',
        'sale.errSmoke': '自检失败',
        'sale.smokePass': '自检通过',
        'sale.smokeFail': '自检有一项没过',
        'sale.errCors': '设置失败',
        'sale.corsSet': '跨域来源：{value}',
        'sale.corsNone': '不允许浏览器直接调用',
        'sale.errModify': '修改失败',
        'sale.noteSaved': '充值说明已保存',
        'sale.errNote': '保存说明失败',
        'sale.errPrice': '保存价格失败',
        'sale.tokenText': '{calls} 次 · {tokens} tokens',
        'sale.errExport': '导出失败',
        'sale.exported': '已导出 {rows} 行',
        'sale.errImport': '导入失败',
        'sale.restored': '已恢复 {added} 把密钥（共 {keys} 把）· {topups} 笔收款{extra}',
        'sale.restoredPrice': ' · 价格已恢复',
        'sale.restoredTrial': ' · 试用设置已恢复',
        'sale.errBackup': '备份失败',
        'sale.backedUp': '已备份 {keys} 把密钥、{ledger} 条流水（{kb} KB）',
        'sale.reportToday': '今日 {calls} 次调用 · {tokens} tokens · {credits} 积分',
        'sale.reportTotal': ' · 累计 {calls} 次 / {credits} 积分',
        'sale.failNone': '最近 1 小时没有失败的调用',
        'sale.failLine': '最近 1 小时失败 {total} 次（{list}）',
        'sale.readyTitle': '开店清单 {done}/{total}',
        'sale.readyAll': '开店清单：全部就绪（{total} 项）',
        'sale.ready.runtime': '已装 llama-server',
        'sale.ready.model': '有可用模型',
        'sale.ready.running': '有模型在跑',
        'sale.ready.selling': '售卖端口已开',
        'sale.ready.publicUrl': '已填对外地址',
        'sale.ready.keys': '已发客户密钥',
        'sale.ready.entry': '有自助入口（试用或购买）',
        'sale.ready.hint.runtime': '找不到 llama-server：点上面的「下载运行时」，或在配置里指 serverExe',
        'sale.ready.hint.model': '还没有模型：去「市场」下一个，或在「已安装」里添加本地文件',
        'sale.ready.hint.running': '模型都停着：启动一个，客户才有东西可调',
        'sale.ready.hint.selling': '点上面的「开始对外销售」',
        'sale.ready.hint.publicUrl': '填「对外地址」，客户要靠它访问（反代 https 或局域网 IP）',
        'sale.ready.hint.keys': '在下面发一把密钥，一个客户一把',
        'sale.ready.hint.entry': '开放试用或购买，陌生人才进得来',
        'sale.freshKey': '新密钥（只显示这一次）：{key}',
        'sale.freshHint': '把它发给客户；插件只存哈希，丢了只能重新建一把。',
        'sale.keyHidden': 'sk-（创建时显示一次）',
        'sale.inviteTitle': '模型接口（{label}）：',
        'sale.customer': '客户',
        'sale.inviteCurl': 'curl 试一下（一行就够）：',
        'sale.invitePrice': '计费：输入 {input} 积分 / 百万 token，输出 {output} 积分 / 百万 token（1 元 = 10 积分）。',
        'sale.inviteCompat': 'OpenAI 兼容：base_url 填 BASE_URL、api_key 填 API_KEY，SDK 不用改。',
        'sale.inviteHeaders': '响应头 x-sale-credits 是本次花费、x-sale-balance 是剩余积分；GET /v1/me 查余额与用量。',
        'sale.inviteRate': '有速率限制时，响应头 x-ratelimit-limit / x-ratelimit-remaining / x-ratelimit-reset 告诉你还能打多少、多久恢复；429 另带 retry-after。',
        'sale.inviteStatement': '对账：GET /v1/statement 直接返回这份对账单（Markdown），或者打开 /account 粘贴密钥自助查看。',
        'sale.inviteTopupNote': '充值：{note}',
        'sale.inviteTopupPlain': '充值：联系卖家（余额不足时接口会返回 402 并附上充值方式）',
        'sale.followOrder': '下单未付款',
        'sale.followBroke': '余额用完',
        'sale.followExpired': '已到期',
        'sale.followQuota': '额度用完',
        'sale.followExpiring': '快到期',
        'sale.followLow': '余额偏低',
        'sale.followIdle': '两周没调用',
        'sale.followNever': '建好还没用过',
        'sale.forever': '永久',
        'sale.daysLeft': '剩 {days} 天',
        'sale.expired': '已过期',
        'sale.errExtend': '续期失败',
        'sale.madeForever': '已改为永久',
        'sale.extended': '已延长 {days} 天',
        'sale.noClipboard': '浏览器没有剪贴板权限，请手动选中上面的文本复制',
        'sale.copied': '接入说明已复制',
        'sale.copyFailed': '复制失败，请手动选中文本',
        'sale.rowMeta': '{prefix}… · {usage} · 余额 {balance}',
        'sale.rpmLimit': '限 {n} 次/分',
        'sale.noRpmLimit': '不限速',
        'sale.concurrency': ' · 并发 {live}/{max}',
        'sale.inflight': ' · 在途 {n}',
        'sale.lastCost': ' · 上次 {credits} 积分',
        'sale.runsLeft': ' · 约还能跑 {n} 次',
        'sale.periodQuota': ' · 本周期 {spent} / {quota} 积分',
        'sale.dayQuota': ' · 今日 {spent} / {quota} 积分（{day}）',
        'sale.onlyModels': ' · 仅 {models}',
        'sale.actionInvite': '说明',
        'sale.errStatement': '取对账单失败',
        'sale.actionStatement': '对账单',
        'sale.actionExtend30': '续 30 天',
        'sale.actionForever': '永久',
        'sale.actionReset': '归零',
        'sale.actionRotate': '换一把',
        'sale.actionEnable': '启用',
        'sale.actionDisable': '停用',
        'sale.actionDelete': '删除',
        'sale.intro': '打开后插件在 salePort 上监听，客户拿各自的密钥调用 /v1；密钥转发时被换成模型自己的密钥，客户永远看不到它。',
        'sale.switching': '正在切换…',
        'sale.stopSelling': '停止对外销售',
        'sale.startSelling': '开始对外销售',
        'sale.listening': '正在监听 :{port}',
        'sale.notListening': '没有监听',
        'sale.topRow': '{label} {spark} {credits} 积分',
        'sale.exportCsv': '导出流水 CSV',
        'sale.backupAll': '备份全部数据',
        'sale.cancelImport': '取消导入',
        'sale.importBackup': '导入备份',
        'sale.restoreHint': '把备份 JSON 贴进来（只恢复密钥、充值记录、价格与试用设置，模型不动）：',
        'sale.importAction': '导入',
        'sale.copyBrief': '复制简报',
        'sale.catalogTitle': '可售模型（/v1/models 返回同一份）：',
        'sale.modelReady': '（在跑）',
        'sale.modelStopped': '（已停止）',
        'sale.addressesTitle': '给客户的地址：',
        'sale.publicPlaceholder': '对外地址，例如 https://api.example.com/v1（空=本机地址）',
        'sale.saveAddress': '保存地址',
        'sale.notePlaceholder': '客户余额不足时看到的充值方式，例如 微信转账 30 元并备注密钥前缀',
        'sale.saveNote': '保存说明',
        'sale.defaultPrice': '默认价格：输入 {input} · 输出 {output} 积分 / 百万 token（1 元 = 10 积分）',
        'sale.savePrice': '改价',
        'sale.autoStartLine': '按需启动：{state} · 客户请求一个停着的模型时自动加载（显卡被别的模型占着就返回 503 gpu_busy）',
        'sale.restartSaved': '崩溃自动重启：{state}',
        'sale.restartLine': '崩溃自动重启：{state} · 上次 {at} 第 {n} 次（延迟 {delay} ms）',
        'sale.restartGaveUp': '崩溃自动重启：已连续失败 {n} 次，停止重试（修好后手动启动一次即可清空）',
        'sale.restartOn': '开启崩溃自动重启',
        'sale.restartOff': '关闭崩溃自动重启',
        'sale.on': '开',
        'sale.off': '关闭',
        'sale.autoStartOff': '关闭按需启动',
        'sale.autoStartOn': '开启按需启动',
        'sale.queueLine': '同时在途：{max}{live} · 满了给 503 queue_full，本机只有一张显卡时建议 1–2',
        'sale.swapLine': '空闲让位：{state} · 客户请求另一个模型时，正占着显卡的模型空闲满 {sec} 秒才会被换下',
        'sale.swapPlaceholder': '秒，0=不换',
        'sale.saveSwap': '保存让位阈值',
        'sale.swapSaved': '空闲让位：{state} · 阈值 {sec} 秒',
        'sale.swapBad': '让位阈值要是不小于 0 的秒数（0 = 永不换下）',
        'sale.queueLive': ' · 当前 {n}',
        'sale.zeroUnlimited': '0 = 不限',
        'sale.saveLimit': '保存上限',
        'sale.smoking': '自检中…',
        'sale.runSmoke': '自检一次',
        'sale.smokeAllOk': '全部通过 · 扣了 {credits} 积分（临时密钥已删）',
        'sale.smokeBad': '有一步没过，见下面',
        'sale.smokeHint': '用临时密钥真实调用一次，检查端口/计费/流水',
        'sale.corsLine': '跨域：{value} · 浏览器直连时用，多个来源用逗号分隔，例如 https://app.example.com 或 *.example.com',
        'sale.corsPlaceholder': 'https://app.example.com,*.example.com（空 = 不允许）',
        'sale.saveCors': '保存跨域',
        'sale.notifyLine': '新订单通知：{state}{last}',
        'sale.digestLine': '每日简报：{state}{last}',
        'sale.digestLast': '上次 {at} {result}',
        'sale.digestPlaceholder': '每天几点发，例如 09:30（空 = 关闭）',
        'sale.saveDigest': '保存时间',
        'sale.digestNow': '现在发一份',
        'sale.digestSaved': '每天 {at} 把当日简报推到通知地址',
        'sale.digestCleared': '已关闭每日简报',
        'sale.digestSent': '简报已发出（HTTP {status}，{ms} ms）',
        'sale.digestBad': '简报没发出去：{error}',
        'sale.digestNoHook': '还没有通知地址',
        'sale.errDigest': '设置失败',
        'sale.notifyPlaceholder': 'https://ntfy.sh/your-topic 或你自己的 webhook（空 = 关闭）',
        'sale.notifyFormatJson': '格式：JSON',
        'sale.notifyFormatText': '格式：纯文本',
        'sale.saveNotify': '保存通知',
        'sale.testNotify': '发一条测试',
        'sale.notifySaved': '新订单会通知到 {url}（{format}）',
        'sale.notifyCleared': '已关闭新订单通知',
        'sale.notifyOk': '通知已发出（HTTP {status}，{ms} ms）',
        'sale.notifyBad': '通知没发出去：{error}',
        'sale.notifyLast': '上次 {at} {result}',
        'sale.errNotify': '设置失败',
        'sale.trialLine': '试用：{state} · 已发 {issued} 把 · 每把送 {credits} 积分（日上限 {daily} · {rpm} 次/分）',
        'sale.trialOpen': '开放',
        'sale.trialOff': '关闭试用',
        'sale.trialOn': '开放在线试用',
        'sale.trialReset': '清空领取记录',
        'sale.buyLine': '自助购买：{state} · 待确认 {pending} · 已售 {paid} · 页面 {page}/buy',
        'sale.buyNotePlaceholder': '付款说明，例如 微信转账后把订单号发我',
        'sale.plansPlaceholder': '套餐 积分:元，例如 10:1, 50:5',
        'sale.savePlans': '保存套餐',
        'sale.openBuy': '开放自助购买',
        'sale.close': '关闭',
        'sale.ordersTitle': '订单（新→旧）',
        'sale.orderRow': '{id} · {email} · {credits} 积分 / {yuan} 元 · {status}',
 'sale.order.pending': '待付款',
 'sale.order.paid': '已付款',
 'sale.order.cancelled': '已取消',
 'sale.order.expired': '已过期',
 'sale.orderWait': '已等 {hours} 小时',
        'sale.confirmPayment': '确认收款',
        'sale.actionCancel': '取消',
        'sale.labelPlaceholder': '客户名，例如 老王',
        'sale.creditsPlaceholder': '余额，空=不限',
        'sale.rpmPlaceholder': '次/分，空=不限',
        'sale.quotaPlaceholder': '额度/周期，空=不限',
        'sale.dailyPlaceholder': '日额度，空=不限',
        'sale.concurrentPlaceholder': '并发，空=不限',
        'sale.expiryPlaceholder': '有效期（天），空=永久',
        'sale.allowPlaceholder': '可用模型，例如 local/*，空=全部',
      },
      en: {
        'panel.label': 'Local models',
        'panel.title': 'Local models',
        'panel.subtitle': 'Download models from the market, add a file you already have, or wire a cloud endpoint in Relay.',
        'tab.installed': 'Installed',
        'tab.market': 'Market',
        'tab.relay': 'Relay',
        'tab.sale': 'Selling',
        'start.args': START_HINTS.en.args,
        'start.port_busy': START_HINTS.en.port_busy,
        'start.backend': START_HINTS.en.backend,
        'start.memory': START_HINTS.en.memory,
        'start.model': START_HINTS.en.model,
        'empty.title': 'No local models yet',
        'empty.add': 'Add a local model',
        'empty.loading': 'Reading…',
        'empty.trial': 'Quick start (installs the runtime, downloads Qwen3-0.6B, starts it)',
        'empty.trialBusy': 'Preparing…',
        'empty.footnote': 'Pick a file → read its header → get recommended parameters → start.',
        'runtime.missing': 'No llama-server yet. Looked in: the plugin\'s serverExe, $LLAMA_SERVER, <model dir>/bin/llama-server, and PATH.',
        'runtime.download': 'Download the runtime (~40 MB)',
        'runtime.downloading': 'Downloading…',
        'runtime.done': 'Installed {what}',
        'runtime.failed': 'Install failed: {error}',
        'runtime.cancelled': 'Cancelled',
        'runtime.installError': 'Could not download the runtime',
        'card.start': 'Start',
        'card.stop': 'Stop',
        'card.delete': 'Delete',
        'card.working': 'Working…',
        'card.running': 'Running · {endpoint}  (pid {pid})',
        'card.arch': 'Arch {arch}',
        'card.archUnknown': 'Arch [—]',
        'card.noLaunch': 'Cannot derive launch parameters: {error}',
        'card.noProvider': 'Not linked to the model picker: {error}',
        'card.context': 'Context window',
        'card.contextHint': '(fits about {max}K, model native {native}K)',
        'notice.dropped': 'This llama-server rejected {flags}; it was dropped so the model could start.',
        'notice.started': 'Started and linked to the model picker ({endpoint}). Open the model menu to pick it.',
        'notice.startedNoRegister': 'Started ({endpoint}) but linking failed: {error}. Add that address in settings by hand.',
        'notice.savedRestart': 'Saved; takes effect after restarting the model',
        'diag.open': 'Diagnose',
        'diag.hint': 'Dump the environment, every model\'s launch parameters and each log tail, ready to paste into an issue',
        'diag.title': 'Diagnostic report',
        'diag.copy': 'Copy',
        'diag.download': 'Download .md',
        'diag.close': 'Close',
        'browse.title': 'Pick a folder',
        'browse.up': 'Up',
        'browse.drives': 'Drives',
        'browse.home': 'Home',
        'browse.close': 'Close',
        'browse.loading': 'Reading…',
        'browse.empty': 'No folders and no .gguf files here.',
        'role.chat': 'chat model',
        'role.projector': 'vision projector',
        'role.embedding': 'embedding model',
        'fits.all': 'fits in VRAM entirely',
        'fits.some': 'not every layer fits',
        'fits.unknown': 'cannot estimate',
        'field.arch': 'Architecture',
        'field.size': 'Size',
        'field.layers': 'Layers',
        'field.native': 'Native context',
        'field.ctx': 'Recommended context',
        'field.kv': 'KV type',
        'field.modelKv': 'Model + KV',
        'hint.kvStride': '(1 of every {stride} layers carries KV, {layers} layers in total)',
        'hint.budget': '({name}about {gb} GB available from {source}{backend}, {reserve} MiB kept for the system and compute buffers)',
        'proj.found': 'Projectors found',
        'proj.mismatch': '  (dimensions do not match)',
        'shards.found': '{n} shard files found',
        'adapters.found': '{n} LoRA adapters found (not mounted by default)',
        'add.already': 'This model is already in the list',
        'add.confirm': 'Confirm to add it, then start it from the list',
        'notice.saved': 'Saved — takes effect when the model restarts',
        'err.kNumber': 'Enter a number greater than 0 (in K)',
        'diag.noClipboard': 'This webview has no clipboard access — select the text and copy it by hand',
        'diag.copied': 'Diagnosis copied',
        'diag.failed': 'Copy failed — select the text by hand',
        'diag.downloaded': 'Diagnosis downloaded',
        'provider.profile': 'This profile cannot register the model picker: {error}. The /v1 address on the card still works.',
        'picker.custom': 'Custom…',
        'toggle.on': 'on',
        'toggle.off': 'off',
        'toggle.none': 'no projector',
        'lan.title': 'LAN',
        'lan.on': 'on',
        'lan.off': 'this machine only',
        'lan.aria': 'LAN access',
        'notice.copied': 'Copied',
        'sale.topupNote': 'Top-up note, e.g. WeChat transfer 30 yuan (recorded with the next top-up)',
        'sale.create': 'Create key',
        'sale.noKeys': 'No customer keys yet. Create one and hand it over — it is metered per call.',
        'sale.balanceInline': ' · {n} left',
        'sale.unmeteredInline': ' · unmetered',
        'sale.recent': 'Recent calls (newest first)',
        'market.cancel': 'Cancel',
        'market.registered': 'Already listed',
        'market.downloaded': 'Downloaded · not listed',
        'market.submitting': 'Starting…',
        'market.download': 'Download',
        'market.attempts': 'Mirrors tried: {list}',
        'market.retry': 'Try another mirror',
        'market.cancelled': 'Cancelled (downloading again resumes from the breakpoint)',
        'market.sizeUnknown': 'size unknown',
        'market.loading': 'Reading the model catalog…',
        'market.dest': 'Downloads to {dir}',
        'market.order': 'Mirror order: {hosts}',
        'market.searchPlaceholder': 'Search GGUF repos on Hugging Face, e.g. qwen3 coder 14b',
        'market.sortDownloads': 'Most downloaded',
        'market.sortLikes': 'Most liked',
        'market.sortUpdated': 'Recently updated',
        'market.searching': 'Searching…',
        'market.search': 'Search',
        'market.searchHint': 'Expand a repo to see every .gguf file, then download one quantisation on its own.',
        'market.noResults': 'No matching GGUF repos.',
        'market.readingFiles': 'Reading files…',
        'market.noGguf': 'This repo has no .gguf files',
        'market.builtin': 'Built-in catalog (works offline)',
        'market.tooBig': 'This file is {size} but this machine can hold about {budget}; it will most likely fail to load (download anyway to run it elsewhere)',
        'catalog.tag.fast': 'Fastest — good for checking the setup',
        'catalog.tag.general': 'Small all-rounder',
        'catalog.tag.starter': 'Recommended starting point',
        'catalog.tag.mem8': 'Runs in 8 GB of RAM',
        'catalog.tag.mem16': 'Needs 16 GB of RAM',
        'catalog.tag.mem32': 'Needs 32 GB of RAM',
        'catalog.tag.moe': 'MoE, 3B active',
        'catalog.tag.code': 'Writes code',
        'catalog.tag.reasoning': 'Reasons before answering',
        'catalog.tag.multimodal': 'Multimodal',
        'relay.verified': 'Verified: {model} → “{reply}” ({ms} ms{tokens})',
        'relay.verifiedTokens': ', {n} tokens',
        'relay.verifyFailed': 'The model list was written, but the check call failed: {error}',
        'relay.kept': 'Kept from the previous entry: {fields}',
        'relay.listSep': ', ',
        'relay.connected': 'Wired {models} models (the endpoint listed {total}, {dropped} non-chat models skipped)',
        'relay.provider': 'Provider {id} · {baseURL}',
        'relay.keyVar': 'Key env {name}{state}',
        'relay.keyStored': ' (stored in the credential vault)',
        'relay.keyReused': ' (left blank, reusing the existing credential)',
        'relay.ready': 'The models are already selectable — no restart needed.',
        'relay.failed': 'Could not connect',
        'relay.intro': 'Turn any OpenAI-compatible endpoint into a provider: read its /models, drop the non-chat models, write it into llm-pi-ai, store the key, then send one real message to prove it works.',
        'relay.url': 'Endpoint',
        'relay.urlHint': 'Without /v1 is fine — the plugin appends it.',
        'relay.id': 'Provider id',
        'relay.idHint': 'The config key; the key env becomes <ID>_API_KEY automatically.',
        'relay.key': 'API key',
        'relay.keyPlaceholder': 'Leave blank to reuse the <ID>_API_KEY already in the vault',
        'relay.keyHint': 'Only written to the vault; the config file just names the variable.',
        'relay.busy': 'Connecting…',
        'relay.connect': 'Connect',
        'sale.errEnable': 'Could not turn it on',
        'sale.errSave': 'Could not save',
        'sale.buyOpen': 'Self-service buying is on — customers order at /buy',
        'sale.buyClosed': 'Self-service buying is off',
        'sale.errConfirm': 'Could not confirm',
        'sale.orderConfirmed': 'Order {id} confirmed; the key appears once when the customer checks /buy',
        'sale.errCancel': 'Could not cancel',
        'sale.orderCancelled': 'Order {id} cancelled',
        'sale.errTrial': 'Could not switch the trial',
        'sale.errCreate': 'Could not create',
        'sale.errRotate': 'Could not rotate',
        'sale.rotated': 'New secret for {label}: the old one stopped working, balance and usage unchanged.',
        'sale.unnamed': 'unnamed',
        'sale.errReset': 'Could not reset',
        'sale.errTopup': 'Could not top up',
        'sale.errPublic': 'Could not save the address',
        'sale.errQueue': 'Could not save',
        'sale.queueSet': 'Shop-wide in-flight limit: {value}',
        'sale.unlimited': 'unlimited',
        'sale.errSmoke': 'Self-check could not run',
        'sale.smokePass': 'Self-check passed',
        'sale.smokeFail': 'Self-check failed one step',
        'sale.errCors': 'Could not save',
        'sale.corsSet': 'Allowed origins: {value}',
        'sale.corsNone': 'browsers may not call it directly',
        'sale.errModify': 'Could not change',
        'sale.noteSaved': 'Top-up note saved',
        'sale.errNote': 'Could not save the note',
        'sale.errPrice': 'Could not save the price',
        'sale.tokenText': '{calls} calls · {tokens} tokens',
        'sale.errExport': 'Could not export',
        'sale.exported': 'Exported {rows} rows',
        'sale.errImport': 'Could not import',
        'sale.restored': 'Restored {added} keys ({keys} in total) · {topups} top-ups{extra}',
        'sale.restoredPrice': ' · prices restored',
        'sale.restoredTrial': ' · trial settings restored',
        'sale.errBackup': 'Could not back up',
        'sale.backedUp': 'Backed up {keys} keys and {ledger} ledger rows ({kb} KB)',
        'sale.reportToday': '{calls} calls today · {tokens} tokens · {credits} credits',
        'sale.reportTotal': ' · {calls} all time / {credits} credits',
        'sale.failNone': 'No failed calls in the last hour',
        'sale.failLine': '{total} failed calls in the last hour ({list})',
        'sale.readyTitle': 'Setup {done}/{total}',
        'sale.readyAll': 'Setup complete ({total} checks)',
        'sale.ready.runtime': 'llama-server installed',
        'sale.ready.model': 'a model is available',
        'sale.ready.running': 'a model is running',
        'sale.ready.selling': 'selling is on',
        'sale.ready.publicUrl': 'public URL set',
        'sale.ready.keys': 'a customer key exists',
        'sale.ready.entry': 'a self-service door (trial or buy)',
        'sale.ready.hint.runtime': 'No llama-server: use "Download the runtime" above, or point serverExe at one',
        'sale.ready.hint.model': 'No model yet: grab one from Market, or add a local file under Installed',
        'sale.ready.hint.running': 'Every model is stopped: start one so customers have something to call',
        'sale.ready.hint.selling': 'Flip "start selling" above',
        'sale.ready.hint.publicUrl': 'Set the address customers should dial (proxied https or a LAN IP)',
        'sale.ready.hint.keys': 'Issue a key below, one per customer',
        'sale.ready.hint.entry': 'Turn on the trial or buying, or strangers have no way in',
        'sale.freshKey': 'New key (shown only once): {key}',
        'sale.freshHint': 'Send it to the customer; only its hash is stored, so a lost key has to be recreated.',
        'sale.keyHidden': 'sk-… (shown once when created)',
        'sale.inviteTitle': 'Model endpoint ({label}):',
        'sale.customer': 'customer',
        'sale.inviteCurl': 'One-line curl to check it:',
        'sale.invitePrice': 'Billing: {input} credits per million input tokens, {output} per million output (1 yuan = 10 credits).',
        'sale.inviteCompat': 'OpenAI-compatible: put BASE_URL in base_url and API_KEY in api_key, no SDK change needed.',
        'sale.inviteHeaders': 'The x-sale-credits response header is what this call cost, x-sale-balance is what is left; GET /v1/me returns both.',
        'sale.inviteRate': 'When rate limited, x-ratelimit-limit / -remaining / -reset say how many calls are left and when they come back; a 429 also carries retry-after.',
        'sale.inviteStatement': 'Reconciliation: GET /v1/statement returns this statement as Markdown, or open /account and paste the key.',
        'sale.inviteTopupNote': 'Top-ups: {note}',
        'sale.inviteTopupPlain': 'Top-ups: ask the seller (a 402 response includes how to pay)',
        'sale.followOrder': 'ordered, never paid',
        'sale.followBroke': 'ran out of credits',
        'sale.followExpired': 'expired',
        'sale.followQuota': 'quota spent',
        'sale.followExpiring': 'expiring soon',
        'sale.followLow': 'low balance',
        'sale.followIdle': 'idle for two weeks',
        'sale.followNever': 'never used',
        'sale.forever': 'never expires',
        'sale.daysLeft': '{days} days left',
        'sale.expired': 'expired',
        'sale.errExtend': 'Could not extend',
        'sale.madeForever': 'Now expires never',
        'sale.extended': 'Extended by {days} days',
        'sale.noClipboard': 'This webview has no clipboard access — select the text above and copy it by hand',
        'sale.copied': 'Invite copied',
        'sale.copyFailed': 'Copy failed — select the text by hand',
        'sale.rowMeta': '{prefix}… · {usage} · balance {balance}',
        'sale.rpmLimit': '{n} calls/min',
        'sale.noRpmLimit': 'no rate limit',
        'sale.concurrency': ' · {live}/{max} in flight',
        'sale.inflight': ' · {n} in flight',
        'sale.lastCost': ' · last call {credits} credits',
        'sale.runsLeft': ' · about {n} calls left',
        'sale.periodQuota': ' · {spent} / {quota} credits this period',
        'sale.dayQuota': ' · {spent} / {quota} credits today ({day})',
        'sale.onlyModels': ' · only {models}',
        'sale.actionInvite': 'Invite',
        'sale.errStatement': 'Could not fetch the statement',
        'sale.actionStatement': 'Statement',
        'sale.actionExtend30': '+30 days',
        'sale.actionForever': 'Never',
        'sale.actionReset': 'Reset',
        'sale.actionRotate': 'New secret',
        'sale.actionEnable': 'Enable',
        'sale.actionDisable': 'Disable',
        'sale.actionDelete': 'Delete',
        'sale.intro': 'Once on, the plugin listens on salePort and each customer calls /v1 with their own key; the key is swapped for the model\'s own key on the way through, so customers never see it.',
        'sale.switching': 'Switching…',
        'sale.stopSelling': 'Stop selling',
        'sale.startSelling': 'Start selling',
        'sale.listening': 'Listening on :{port}',
        'sale.notListening': 'Not listening',
        'sale.topRow': '{label} {spark} {credits} credits',
        'sale.exportCsv': 'Export ledger CSV',
        'sale.backupAll': 'Back up everything',
        'sale.cancelImport': 'Cancel import',
        'sale.importBackup': 'Import a backup',
        'sale.restoreHint': 'Paste the backup JSON (restores keys, top-ups, prices and trial settings; models untouched):',
        'sale.importAction': 'Import',
        'sale.copyBrief': 'Copy the brief',
        'sale.catalogTitle': 'Sellable models (same list as /v1/models):',
        'sale.modelReady': ' (running)',
        'sale.modelStopped': ' (stopped)',
        'sale.addressesTitle': 'Addresses to give customers:',
        'sale.publicPlaceholder': 'Public address, e.g. https://api.example.com/v1 (blank = this machine)',
        'sale.saveAddress': 'Save address',
        'sale.notePlaceholder': 'How to pay, shown when a customer runs out — e.g. WeChat transfer 30 yuan, note the key prefix',
        'sale.saveNote': 'Save note',
        'sale.defaultPrice': 'Default price: {input} input · {output} output credits per million tokens (1 yuan = 10 credits)',
        'sale.savePrice': 'Save price',
        'sale.autoStartLine': 'Start on demand: {state} · a request for a stopped model loads it (returns 503 gpu_busy while another model holds the GPU)',
        'sale.restartSaved': 'Restart after a crash: {state}',
        'sale.restartLine': 'Restart after a crash: {state} · last {at}, attempt {n}, after {delay} ms',
        'sale.restartGaveUp': 'Restart after a crash: gave up after {n} failed attempts (start it by hand once it is fixed)',
        'sale.restartOn': 'Bring crashed models back',
        'sale.restartOff': 'Stop restarting crashed models',
        'sale.on': 'on',
        'sale.off': 'off',
        'sale.autoStartOff': 'Turn start-on-demand off',
        'sale.autoStartOn': 'Turn start-on-demand on',
        'sale.queueLine': 'Shop-wide in flight: {max}{live} · beyond it returns 503 queue_full; 1–2 is right for a single GPU',
        'sale.swapLine': 'Idle hand-over: {state} · a different model may take the card only after the busy one sits unused for {sec}s',
        'sale.swapPlaceholder': 'seconds, 0 = never',
        'sale.saveSwap': 'Save hand-over threshold',
        'sale.swapSaved': 'Idle hand-over: {state} · threshold {sec}s',
        'sale.swapBad': 'The threshold has to be zero or more seconds (0 = never hand the card over)',
        'sale.queueLive': ' · {n} now',
        'sale.zeroUnlimited': '0 = unlimited',
        'sale.saveLimit': 'Save limit',
        'sale.smoking': 'Checking…',
        'sale.runSmoke': 'Run a self-check',
        'sale.smokeAllOk': 'All steps passed · charged {credits} credits (the temporary key is deleted)',
        'sale.smokeBad': 'One step failed — see below',
        'sale.smokeHint': 'One real call with a temporary key, checking the port, billing and the ledger',
        'sale.corsLine': 'Origins: {value} · for direct browser calls; separate several with commas, e.g. https://app.example.com or *.example.com',
        'sale.corsPlaceholder': 'https://app.example.com,*.example.com (blank = browsers not allowed)',
        'sale.saveCors': 'Save origins',
        'sale.notifyLine': 'New-order webhook: {state}{last}',
        'sale.digestLine': 'Daily digest: {state}{last}',
        'sale.digestLast': 'last {at} {result}',
        'sale.digestPlaceholder': 'HH:MM to send at, e.g. 09:30 (empty = off)',
        'sale.saveDigest': 'Save time',
        'sale.digestNow': 'Send one now',
        'sale.digestSaved': 'Every day at {at} the brief goes to the webhook',
        'sale.digestCleared': 'Daily digest is off',
        'sale.digestSent': 'Digest sent (HTTP {status}, {ms} ms)',
        'sale.digestBad': 'Digest not sent: {error}',
        'sale.digestNoHook': 'no webhook configured yet',
        'sale.errDigest': 'Could not save it',
        'sale.notifyPlaceholder': 'https://ntfy.sh/your-topic or your own webhook (empty = off)',
        'sale.notifyFormatJson': 'Format: JSON',
        'sale.notifyFormatText': 'Format: plain text',
        'sale.saveNotify': 'Save webhook',
        'sale.testNotify': 'Send a test',
        'sale.notifySaved': 'New orders will post to {url} ({format})',
        'sale.notifyCleared': 'New-order webhook is off',
        'sale.notifyOk': 'Sent (HTTP {status}, {ms} ms)',
        'sale.notifyBad': 'The webhook failed: {error}',
        'sale.notifyLast': 'last {at} {result}',
        'sale.errNotify': 'could not save it',
        'sale.trialLine': 'Trial: {state} · {issued} issued · {credits} credits each (daily cap {daily} · {rpm} calls/min)',
        'sale.trialOpen': 'open',
        'sale.trialOff': 'Turn the trial off',
        'sale.trialOn': 'Open the online trial',
        'sale.trialReset': 'Clear the issued list',
        'sale.buyLine': 'Self-service: {state} · {pending} pending · {paid} sold · page {page}/buy',
        'sale.buyNotePlaceholder': 'Payment note, e.g. send me the order id after the transfer',
        'sale.plansPlaceholder': 'Plans credits:yuan, e.g. 10:1, 50:5',
        'sale.savePlans': 'Save plans',
        'sale.openBuy': 'Open self-service buying',
        'sale.close': 'Close',
        'sale.ordersTitle': 'Orders (newest first)',
        'sale.orderRow': '{id} · {email} · {credits} credits / {yuan} yuan · {status}',
 'sale.order.pending': 'unpaid',
 'sale.order.paid': 'paid',
 'sale.order.cancelled': 'cancelled',
 'sale.order.expired': 'expired',
 'sale.orderWait': 'waiting {hours}h',
        'sale.confirmPayment': 'Mark paid',
        'sale.actionCancel': 'Cancel',
        'sale.labelPlaceholder': 'Customer name, e.g. Wang',
        'sale.creditsPlaceholder': 'Balance, blank = unlimited',
        'sale.rpmPlaceholder': 'Calls/min, blank = unlimited',
        'sale.quotaPlaceholder': 'Quota/period, blank = unlimited',
        'sale.dailyPlaceholder': 'Daily quota, blank = unlimited',
        'sale.concurrentPlaceholder': 'Concurrency, blank = unlimited',
        'sale.expiryPlaceholder': 'Valid for (days), blank = forever',
        'sale.allowPlaceholder': 'Models, e.g. local/*, blank = all',
      },
    }

    /** `{name}` placeholders, so a translated sentence keeps one argument order. */
    const fill = (text, params) =>
      params
        ? String(text).replace(/\{(\w+)\}/g, (whole, name) =>
            Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : whole)
        : String(text)

    /** Identity until apply() binds the host locale service. */
    let t = (key, fallback, params) => fill(fallback === undefined ? key : fallback, params)

    /**
     * One catalog line: the size is drawn separately, and the trailing sentence
     * comes from the Host's `tag` so it can be translated. Older Hosts send only
     * `note`, which is still shown as-is.
     */
    const catalogNote = (entry) => {
      const raw = String(entry?.note ?? '').replace(/^\s*[\d.]+\s*(GB|MB)\s*·?\s*/i, '').trim()
      const tag = String(entry?.tag ?? '')
      if (!tag) return raw
      return t('catalog.tag.' + tag, raw)
    }

    /** Localised start-failure hint; '' when the reason code is unknown. */
    const startHint = (reason) => {
      const code = String(reason || '')
      const key = 'start.' + code
      const value = t(key, '')
      return value === key ? '' : value
    }

    // ---- bridge -------------------------------------------------------

    const call = (req) =>
      fetch(API, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          // Custom header + JSON content type are both required by the Host:
          // a cross-origin page cannot set either without a CORS preflight the
          // server never answers, which is what blocks CSRF on this route.
          'x-local-models': '1',
        },
        body: JSON.stringify(req),
        // A request that never settles would pin every control it disabled, so
        // give up well past the slowest real operation (a model reload).
        signal: AbortSignal.timeout(120000),
      }).then(async (res) => {
        const text = await res.text().catch(() => '')
        try {
          return text ? JSON.parse(text) : { ok: false, error: `HTTP ${res.status}` }
        } catch {
          return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 120)}` }
        }
      }).catch((error) => ({ ok: false, error: String(error) }))

    /** Human-readable byte size. */
    const sizeText = (bytes) => {
      if (!Number.isFinite(bytes) || bytes <= 0) return null
      const gb = bytes / 1024 ** 3
      if (gb >= 1) return `${gb.toFixed(2)} GB`
      return `${(bytes / 1024 ** 2).toFixed(0)} MB`
    }

    // A model needs room for weights plus the KV cache; we only know the weight
// size here, so 94% is the line where 'probably will not load' starts.
const tooBigFor = (bytes, budgetMiB) => {
  const total = Number(bytes)
  const budget = Number(budgetMiB)
  if (!Number.isFinite(total) || total <= 0) return false
  if (!Number.isFinite(budget) || budget <= 0) return false
  return total > budget * 1024 ** 2 * 0.94
}

const budgetText = (mib) => {
  const value = Number(mib)
  if (!Number.isFinite(value) || value <= 0) return '-'
  return value >= 1024 ? (value / 1024).toFixed(1) + ' GB' : Math.round(value) + ' MB'
}

/** Compact count for download/like totals: 1200 -> 1.2k, 335240 -> 335k. */
    const compactCount = (value) => {
      const n = Number(value)
      if (!Number.isFinite(n) || n <= 0) return '0'
      if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
      if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k'
      return String(n)
    }

    // ---- styles -------------------------------------------------------

    const css = {
      // The host gives a custom panel no scroll container of its own, so this
      // root owns the height and the tab body below is the scroll area. Without
      // it the 23-row market list is clipped at the viewport and there is
      // nothing to drag.
      page: {
        padding: '24px 32px',
        maxWidth: '900px',
        height: '100%',
        // When the host renders this panel into an auto-height box, 100% is
        // auto and nothing would scroll — the cap keeps the body bounded.
        maxHeight: '100vh',
        minHeight: 0,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: '14px',
        lineHeight: '1.6',
      },
      body: {
        flex: '1 1 auto',
        minHeight: 0,
        maxHeight: 'calc(100vh - 220px)',
        overflowY: 'auto',
        overflowX: 'hidden',
        // Room for the scrollbar so rows do not shift under it.
        paddingRight: '6px',
        // Keep the last row off the panel edge when scrolled to the bottom.
        paddingBottom: '8px',
      },
      title: { fontSize: '20px', fontWeight: 600, marginBottom: '4px' },
      subtitle: {
        color: 'var(--dsw-alias-label-caption)',
        fontSize: '13px',
        marginBottom: '24px',
      },
      tabs: {
        display: 'flex',
        gap: '4px',
        borderBottom: '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.2))',
        marginBottom: '20px',
      },
      tab: (active) => ({
        padding: '8px 14px',
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        fontSize: '14px',
        color: active
          ? 'var(--dsw-alias-label-primary)'
          : 'var(--dsw-alias-label-caption)',
        borderBottom: active
          ? '2px solid var(--dsw-alias-accent-fill, #3b82f6)'
          : '2px solid transparent',
        marginBottom: '-1px',
        fontFamily: 'inherit',
      }),
      empty: {
        border: '1px dashed var(--dsw-alias-border-secondary, rgba(128,128,128,.3))',
        borderRadius: 'var(--dsw-radius-md, 8px)',
        padding: '48px 24px',
        textAlign: 'center',
        color: 'var(--dsw-alias-label-caption)',
      },
      card: {
        border: '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.2))',
        borderRadius: 'var(--dsw-radius-md, 8px)',
        padding: '14px 16px',
        marginBottom: '10px',
      },
      btn: (primary) => ({
        padding: '7px 16px',
        borderRadius: 'var(--dsw-radius-md, 8px)',
        border: primary
          ? 'none'
          : '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.3))',
        background: primary ? 'var(--dsw-alias-accent-fill, #3b82f6)' : 'transparent',
        color: primary ? '#fff' : 'var(--dsw-alias-label-primary)',
        cursor: 'pointer',
        fontSize: '13px',
        fontFamily: 'inherit',
        whiteSpace: 'nowrap',
      }),
      row: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '12px',
      },
      mono: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '12px',
        color: 'var(--dsw-alias-label-caption)',
      },
      track: {
        height: '6px',
        borderRadius: '3px',
        background: 'var(--dsw-alias-border-secondary, rgba(128,128,128,.25))',
        overflow: 'hidden',
        marginTop: '10px',
      },
      fill: {
        height: '100%',
        background: 'var(--dsw-alias-accent-fill, #3b82f6)',
        transition: 'width 240ms linear',
      },
      badge: (tone) => ({
        display: 'inline-flex',
        alignItems: 'center',
        height: '22px',
        padding: '0 8px',
        borderRadius: '6px',
        fontSize: '12px',
        fontFamily: 'inherit',
        whiteSpace: 'nowrap',
        color: tone === 'error'
          ? 'var(--dsw-alias-label-error, #dc2626)'
          : 'var(--dsw-alias-label-caption)',
      }),
      // Popover cell: label left, value right, chevron at the end — the same
      // shape the host uses for 模型 and 推理等级.
      tierChip: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        height: '26px',
        padding: '0 10px',
        borderRadius: '6px',
        border: '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.35))',
        background: 'transparent',
        fontSize: '12px',
        fontFamily: 'inherit',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      },
      tierInput: {
        width: '92px',
        height: '26px',
        padding: '0 8px',
        borderRadius: '6px',
        border: '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.35))',
        background: 'transparent',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: '12px',
        fontFamily: 'inherit',
      },
      menuCell: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        width: '100%',
        minHeight: '34px',
        padding: '0 10px',
        border: 'none',
        background: 'transparent',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: '13px',
        fontFamily: 'inherit',
        textAlign: 'left',
        cursor: 'pointer',
        borderRadius: 'var(--dsw-radius-sm, 6px)',
      },
      menuCellLabel: {
        flex: 'none',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: '13px',
      },
      menuCellValue: {
        flex: '1 1 auto',
        minWidth: 0,
        textAlign: 'right',
        color: 'var(--dsw-alias-label-caption)',
        fontSize: '13px',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      },
      menuCellChevron: {
        flex: 'none',
        color: 'var(--dsw-alias-label-caption)',
        fontSize: '13px',
        lineHeight: 1,
      },
      menuNote: {
        padding: '2px 10px 4px',
        fontSize: '11px',
        color: 'var(--dsw-alias-label-caption)',
      },
      // Sub-pane header: back chevron plus the pane title.
      menuBack: {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        width: '100%',
        minHeight: '34px',
        padding: '0 10px 0 4px',
        border: 'none',
        background: 'transparent',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: '13px',
        fontFamily: 'inherit',
        textAlign: 'left',
        cursor: 'pointer',
      },
      menuBackChevron: {
        flex: 'none',
        color: 'var(--dsw-alias-label-caption)',
        fontSize: '15px',
        lineHeight: 1,
        width: '16px',
        textAlign: 'center',
      },
      // Sub-pane option row: value left, check on the right when selected.
      menuOption: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        width: '100%',
        minHeight: '34px',
        padding: '0 12px',
        border: 'none',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: '13px',
        fontFamily: 'inherit',
        textAlign: 'left',
        cursor: 'pointer',
        borderRadius: 'var(--dsw-radius-sm, 6px)',
      },
      menuCheck: {
        flex: 'none',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: '13px',
      },
      browseRow: (selectable) => ({
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        width: '100%',
        padding: '7px 10px',
        border: 'none',
        background: 'transparent',
        color: selectable
          ? 'var(--dsw-alias-label-primary)'
          : 'var(--dsw-alias-label-caption)',
        cursor: 'pointer',
        fontSize: '13px',
        fontFamily: 'inherit',
        textAlign: 'left',
        borderRadius: 'var(--dsw-radius-sm, 6px)',
      }),
      crumb: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '12px',
        color: 'var(--dsw-alias-label-caption)',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        flex: 1,
        minWidth: 0,
      },
    }

    // ---- file browser --------------------------------------------------

    /**
     * In-app browser for `.gguf` files.
     *
     * Built from Host listings rather than a native dialog: the Electron
     * `dialog` module is not reachable from a plugin, and the shipped pickers
     * only choose directories.
     */
    function FileBrowser({ onPick, onClose }) {
      const [listing, setListing] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [loading, setLoading] = React.useState(false)

      const go = React.useCallback((path) => {
        setLoading(true)
        setError(null)
        void call({ op: 'browse', path }).then((r) => {
          setLoading(false)
          if (r.ok) setListing(r)
          else {
            setError(r.error)
            // Keep the last good listing on screen; only the message changes.
          }
        })
      }, [])

      // Open at the home directory so the first view is somewhere useful.
      React.useEffect(() => { go('') }, [go])

      const entries = listing?.entries ?? []

      return h('div', { style: { ...css.card, marginTop: '12px' } },
        h('div', { style: { ...css.row, marginBottom: '10px' } },
          h('div', { style: css.crumb, title: listing?.path || t('browse.title', '选择位置') },
            listing?.path ? listing.path : t('browse.title', '选择位置')),
          h('div', { style: { display: 'flex', gap: '8px', flex: 'none' } },
            listing && listing.parent !== undefined && listing.parent !== null && listing.parent !== ''
              ? h('button', { style: css.btn(false), onClick: () => go(listing.parent) }, t('browse.up', '上一级'))
              : null,
            listing && listing.path
              ? h('button', { style: css.btn(false), onClick: () => go('') }, t('browse.drives', '盘符'))
              : null,
            listing && listing.home && listing.path !== listing.home
              ? h('button', { style: css.btn(false), onClick: () => go(listing.home) }, t('browse.home', '主目录'))
              : null,
            h('button', { style: css.btn(false), onClick: onClose }, t('browse.close', '关闭')),
          ),
        ),

        error ? h('div', { style: { ...css.mono, marginBottom: '8px' } }, error) : null,
        loading ? h('div', { style: css.mono }, t('browse.loading', '读取中…')) : null,

        entries.length === 0 && !loading
          ? h('div', { style: { ...css.mono, padding: '12px 10px' } },
              t('browse.empty', '这里没有文件夹，也没有 .gguf 文件。'))
          : h('div', { style: { maxHeight: '300px', overflowY: 'auto' } },
              ...entries.map((entry) =>
                h('button', {
                  key: entry.path,
                  style: css.browseRow(entry.kind === 'dir' || entry.kind === 'file'),
                  onClick: () =>
                    entry.kind === 'dir' ? go(entry.path) : onPick(entry.path),
                  title: entry.path,
                },
                  h('span', { style: { flex: 'none', width: '16px', opacity: 0.6 } },
                    entry.kind === 'dir' ? '📁' : '📄'),
                  h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                    entry.name),
                  entry.size
                    ? h('span', { style: { ...css.mono, flex: 'none' } }, sizeText(entry.size))
                    : null,
                ),
              ),
            ),
      )
    }

    // ---- preflight card -------------------------------------------------

    /** One `label: value` line; a null value renders as a placeholder. */
    function Field({ label, value, hint }) {
      return h('div', { style: { display: 'flex', gap: '12px', fontSize: '13px', lineHeight: '1.9' } },
        h('span', { style: { ...css.mono, width: '96px', flex: 'none' } }, label),
        h('span', null,
          value === null || value === undefined
            ? h('span', { style: css.mono }, '[—]')
            : value,
        ),
        hint ? h('span', { style: css.mono }, hint) : null,
      )
    }

    /**
     * What was found in the file, before committing to it.
     *
     * Every number here comes from the GGUF header and a VRAM probe; nothing is
     * guessed, and a missing input shows `[—]` rather than a plausible figure.
     */
    function Preflight({ result, onCancel, onConfirm, busy }) {
      const { info, plan, companions, hardware } = result
      const roleText = { chat: t('role.chat', '对话模型'), projector: t('role.projector', '视觉投影器'), embedding: t('role.embedding', '嵌入模型') }[info.role]
      const gb = (bytes) => `${(bytes / 1024 ** 3).toFixed(2)} GB`

      const projector = companions?.projector ?? []
      const shards = companions?.shards ?? []
      const adapters = companions?.adapters ?? []
      const problems = companions?.problems ?? []

      const fitsBadge = plan.fitsEntirely === true
        ? { text: t('fits.all', '可以全量放显存'), color: 'var(--dsw-alias-label-success, #16a34a)' }
        : plan.fitsEntirely === false
          ? { text: t('fits.some', '放不下全部层'), color: 'var(--dsw-alias-label-error, #dc2626)' }
          : { text: t('fits.unknown', '无法估算'), color: 'var(--dsw-alias-label-caption)' }

      return h('div', { style: { ...css.card, marginTop: '12px' } },
        h('div', { style: { ...css.row, marginBottom: '10px' } },
          h('div', { style: { fontWeight: 500, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } },
            info.path.split(/[\\/]/).pop()),
          h('span', { style: { ...css.mono, color: fitsBadge.color, flex: 'none' } }, fitsBadge.text),
        ),

        h(Field, { label: t('field.arch', '架构'), value: info.architecture, hint: roleText }),
        h(Field, { label: t('field.size', '大小'), value: gb(info.sizeBytes) }),
        h(Field, {
          label: t('field.layers', '层数'),
          value: info.layerCount === null ? null : String(info.layerCount),
          hint: info.kvStride ? t('hint.kvStride', '（每 {stride} 层 1 层有 KV，共 {layers} 层）', { stride: info.kvStride, layers: info.kvLayerCount }) : null,
        }),
        h(Field, { label: t('field.native', '原生上下文'), value: info.contextTrain === null ? null : info.contextTrain.toLocaleString() }),

        h('div', { style: { borderTop: '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.2))', margin: '10px 0' } }),

        h(Field, { label: t('field.ctx', '推荐上下文'), value: plan.contextSize === null ? null : plan.contextSize.toLocaleString() }),
        h(Field, { label: t('field.kv', 'KV 类型'), value: plan.kvType }),
        // Labelled for what it measures. Compute buffers are extra and are
        // covered by the reserve, so calling this "预计显存" read as a promise
        // the running model then broke by ~0.4 GB.
        h(Field, {
          label: t('field.modelKv', '模型 + KV'),
          value: plan.estimatedVramBytes === null ? null : gb(plan.estimatedVramBytes),
          // The source is printed because the budget is no longer always a
          // dedicated card: an AMD APU reports shared memory, and a CPU-only
          // machine reports system RAM. Same number, very different meaning.
          hint: hardware?.vramMiB
            ? t('hint.budget', '（{name}可用预算 {gb} GB，来源 {source}{backend}，另留 {reserve} MiB 给系统与计算缓冲区）', { name: hardware.name ? hardware.name + ' · ' : '', gb: (hardware.vramMiB / 1024).toFixed(1), source: hardware.source, backend: hardware.backend ? ' / ' + hardware.backend : '', reserve: hardware.reserveMiB })
            : null,
        }),

        projector.length
          ? h('div', { style: { marginTop: '12px' } },
              h('div', { style: { ...css.mono, marginBottom: '4px' } }, t('proj.found', '发现的视觉投影器')),
              ...projector.map((p) =>
                h('div', { key: p.path, style: { fontSize: '13px' } },
                  `· ${p.name}  ${gb(p.sizeBytes)}`,
                  p.matches ? '' : h('span', { style: { color: 'var(--dsw-alias-label-error, #dc2626)' } }, t('proj.mismatch', '  （维度不匹配）')),
                ),
              ),
            )
          : null,

        shards.length
          ? h('div', { style: { marginTop: '8px', ...css.mono } },
              t('shards.found', '发现 {n} 个分片文件', { n: shards.length }))
          : null,

        adapters.length
          ? h('div', { style: { marginTop: '8px', ...css.mono } },
              t('adapters.found', '发现 {n} 个 LoRA 适配器（需手动启用，不默认挂载）', { n: adapters.length }))
          : null,

        problems.length
          ? h('div', { style: { marginTop: '10px' } },
              ...problems.map((text, i) =>
                h('div', {
                  key: i,
                  style: {
                    fontSize: '13px',
                    color: 'var(--dsw-alias-label-error, #dc2626)',
                    marginBottom: '2px',
                  },
                }, `⚠ ${text}`),
              ),
            )
          : null,

        plan.warnings?.length
          ? h('div', { style: { marginTop: '10px' } },
              ...plan.warnings.map((text, i) =>
                h('div', { key: i, style: { ...css.mono, marginBottom: '2px' } }, `· ${text}`),
              ),
            )
          : null,

        h('div', { style: { ...css.row, marginTop: '14px' } },
          h('span', { style: css.mono },
            result.alreadyAdded ? t('add.already', '这个模型已经在列表里了') : t('add.confirm', '确认后即可在列表里启动')),
          h('div', { style: { display: 'flex', gap: '8px' } },
            h('button', { style: css.btn(false), onClick: onCancel },
              result.alreadyAdded ? '关闭' : '取消'),
            result.alreadyAdded
              ? null
              : h('button', { style: css.btn(true), onClick: onConfirm, disabled: busy },
                  busy ? '添加中…' : '确认添加'),
          ),
        ),
      )
    }

    // ---- panels -------------------------------------------------------

    /** The installed-models tab. */
    function InstalledTab() {
      const [state, setState] = React.useState({ models: [], currentId: null })
      const [status, setStatus] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [busyId, setBusyId] = React.useState(null)
      const [picking, setPicking] = React.useState(false)
      const [pending, setPending] = React.useState(null)
      const [notice, setNotice] = React.useState(null)
      const [diagnosis, setDiagnosis] = React.useState(null)

      const refresh = React.useCallback(() => {
        void call({ op: 'list' }).then((r) => {
          if (r.ok) setState({ models: r.models ?? [], currentId: r.currentId ?? null })
        })
        void call({ op: 'status' }).then((r) => {
          if (r.ok) setStatus(r)
        })
      }, [])

      React.useEffect(() => {
        refresh()
        // Model starts are slow; a light poll keeps the badges honest without
        // pretending to know when a process will be ready.
        const timer = setInterval(refresh, 5000)
        return () => clearInterval(timer)
      }, [refresh])

      const running = status?.running ?? []

      const startModel = (id) => {
        setBusyId(id)
        setNotice(null)
        void call({ op: 'start', id }).then((r) => {
          setBusyId(null)
          if (!r.ok) {
            // The host reads the server log and names the failure; showing only
            // "exit code 1" would send the user looking through 3000 lines.
            // The host answers with a machine-readable `reason` next to its
            // Chinese `hint`; prefer the localised sentence and keep the raw
            // text so a bug report still carries what llama-server said.
            const why = startHint(r.reason) || r.hint || ''
            setNotice({ kind: 'error', text: why ? r.error + ' —— ' + why : r.error })
            return
          }
          const base = r.registered
            ? t('notice.started', '已启动并接入模型选择器（{endpoint}）。打开模型菜单即可选到它。', { endpoint: r.endpoint })
            : t('notice.startedNoRegister', '已启动（{endpoint}），但自动接入失败：{error}。可在设置里手动添加这个地址。', { endpoint: r.endpoint, error: r.registerError })
          // A build that rejected a flag still runs, but the user must know the
          // speed or the thinking switch they asked for is not in effect.
          const dropped = Array.isArray(r.dropped) && r.dropped.length
            ? ' ' + t('notice.dropped', '这个 llama-server 不认识 {flags}，已去掉后启动。', { flags: r.dropped.join(' / ') })
            : ''
          setNotice({ kind: dropped ? 'warn' : 'info', text: base + dropped })
          refresh()
        })
      }

      const stopModel = (id) => {
        setBusyId(id)
        setNotice(null)
        void call({ op: 'stop', id }).then((r) => {
          setBusyId(null)
          if (!r.ok) setNotice({ kind: 'error', text: r.error })
          refresh()
        })
      }

      const setContext = (id, contextSize) => {
        setBusyId(id)
        setNotice(null)
        return call({ op: 'setContext', id, contextSize }).then((r) => {
          setBusyId(null)
          if (!r.ok) {
            setNotice({ kind: 'error', text: r.error })
            return r
          }
          setNotice(r.warning ? { kind: 'info', text: r.warning } : null)
          refresh()
          return r
        })
      }

      const setThinking = (id, disable) => {
        setBusyId(id)
        setNotice(null)
        return call({ op: 'setThinking', id, disable }).then((r) => {
          setBusyId(null)
          if (!r.ok) {
            setNotice({ kind: 'error', text: r.error })
            return r
          }
          setNotice(
            r.needsRestart
              ? { kind: 'info', text: t('notice.saved', '已保存，重启模型后生效') }
              : null,
          )
          refresh()
          return r
        })
      }

      const setProjector = (id, enable) => {
        setBusyId(id)
        setNotice(null)
        return call({ op: 'setProjector', id, enable }).then((r) => {
          setBusyId(null)
          if (!r.ok) {
            setNotice({ kind: 'error', text: r.error })
            return r
          }
          setNotice(r.needsRestart
            ? { kind: 'info', text: t('notice.saved', '已保存，重启模型后生效') }
            : null)
          refresh()
          return r
        })
      }

      const setLan = (id, enable, extra = {}) => {
        setBusyId(id)
        setNotice(null)
        return call({ op: 'setLan', id, enable, ...extra }).then((r) => {
          setBusyId(null)
          if (!r.ok) {
            setNotice({ kind: 'error', text: r.error })
            return r
          }
          setNotice(null)
          // A freshly minted key is shown once, like a hosted API does.
          if (r.generated) setRevealedKey({ id, key: r.generated })
          refresh()
          return r
        })
      }

      const [customFor, setCustomFor] = React.useState(null)
      const [customK, setCustomK] = React.useState('')
      // A key returned by the Host, shown once until dismissed.
      const [revealedKey, setRevealedKey] = React.useState(null)

      const submitCustom = (id) => {
        const k = Number(customK)
        if (!Number.isFinite(k) || k <= 0) {
          setNotice({ kind: 'error', text: t('err.kNumber', '请输入大于 0 的数字（单位 K）') })
          return
        }
        // Whole K, floored, so 1.5 K means 1536 tokens rather than a fraction.
        void setContext(id, Math.max(512, Math.round(k * 1024))).then((r) => {
          if (r?.ok) { setCustomFor(null); setCustomK('') }
        })
      }

      // Choosing a file only inspects it; nothing is recorded until the
      // preflight card is confirmed.
      const pick = (path) => {
        setPicking(false)
        setBusy(true)
        setNotice(null)
        void call({ op: 'inspect', path }).then((r) => {
          setBusy(false)
          if (!r.ok) {
            setNotice({ kind: 'error', text: r.error })
            return
          }
          setPending({ path, ...r })
        })
      }

      const confirm = () => {
        if (!pending) return
        setBusy(true)
        void call({ op: 'add', path: pending.path }).then((r) => {
          setBusy(false)
          if (!r.ok) {
            setNotice({ kind: 'error', text: r.error })
            return
          }
          setPending(null)
          setNotice(null)
          refresh()
        })
      }

      const remove = (id) => {
        void call({ op: 'remove', id }).then(refresh)
      }

      const noticeBar = notice
        ? h('div', {
            style: {
              marginTop: '12px',
              padding: '8px 12px',
              borderRadius: 'var(--dsw-radius-md, 8px)',
              border: '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.3))',
              color: notice.kind === 'error'
                ? 'var(--dsw-alias-label-error, #dc2626)'
                : notice.kind === 'warn'
                  ? 'var(--dsw-alias-label-warning, #d97706)'
                  : 'var(--dsw-alias-label-caption)',
              fontSize: '13px',
              wordBreak: 'break-all',
            },
          }, notice.text)
        : null

      // A missing server path is a configuration problem, not a user error —
      // and the Host already searched every location, so the message names
      // them and offers the one action that fixes it: fetch the release.
      const runtimeJob = status?.runtime ?? null
      const runtimeBusy = runtimeJob?.state === 'running'
      const mb = (bytes) => `${(Number(bytes ?? 0) / 1048576).toFixed(1)} MB`
      const runtimeNote = runtimeBusy
        ? `${runtimeJob.stage} ${mb(runtimeJob.received)}${runtimeJob.total ? ` / ${mb(runtimeJob.total)}` : ''}`
        : runtimeJob?.state === 'done'
          ? t('runtime.done', '已安装 {what}', { what: runtimeJob.version || runtimeJob.file })
          : runtimeJob?.state === 'error'
            ? t('runtime.failed', '安装失败：{error}', { error: runtimeJob.error })
            : runtimeJob?.state === 'cancelled' ? t('runtime.cancelled', '已取消') : ''
      const installRuntime = () => {
        setNotice(null)
        void call({ op: 'installRuntime' }).then((result) => {
          if (!result?.ok) setNotice({ kind: 'error', text: result?.error ?? t('runtime.installError', '下载运行时失败') })
          refresh()
        })
      }
      const serverWarning = status && !status.serverExeFound
        ? h('div', { style: { ...css.mono, marginBottom: '10px' } },
            t('runtime.missing', '还没有可用的 llama-server。已查找：插件配置 serverExe、环境变量 LLAMA_SERVER、<模型目录>/bin/llama-server、PATH。'),
            h('div', { style: { marginTop: '8px', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
              h('button', {
                style: css.btn(!runtimeBusy),
                disabled: runtimeBusy,
                onClick: installRuntime,
              }, runtimeBusy
                ? t('runtime.downloading', '下载中…')
                : t('runtime.download', '下载运行时（约 40 MB）')),
              runtimeNote
                ? h('span', {
                    style: {
                      color: runtimeJob?.state === 'error'
                        ? 'var(--dsw-alias-label-error, #dc2626)'
                        : 'var(--dsw-alias-label-caption)',
                      wordBreak: 'break-all',
                    },
                  }, runtimeNote)
                : null,
            ),
          )
        : null

      // What the user pastes into an issue: environment, every model's launch
      // parameters, and the tail of each llama-server log. Built from the same
      // state the panel reads, so it cannot drift from what is on screen.
      const runDiagnose = () => {
        setNotice(null)
        void call({ op: 'diagnose' }).then((result) => {
          if (!result?.ok) {
            setNotice({ kind: 'error', text: result?.error ?? '诊断失败' })
            return
          }
          setDiagnosis(result)
        })
      }
      const copyDiagnosis = () => {
        const clip = typeof navigator === 'undefined' ? null : navigator.clipboard
        if (!clip || typeof clip.writeText !== 'function') {
          setNotice({ kind: 'text', text: t('diag.noClipboard', '浏览器没有剪贴板权限，请手动选中文本复制') })
          return
        }
        void clip.writeText(diagnosis.report).then(
          () => setNotice({ kind: 'text', text: t('diag.copied', '诊断报告已复制') }),
          () => setNotice({ kind: 'error', text: t('diag.failed', '复制失败，请手动选中文本') }),
        )
      }
      // A file survives a browser tab closing, a clipboard timeout and a
      // support channel that mangles long text.
      const downloadDiagnosis = () => {
        const blob = new Blob([diagnosis.report], { type: 'text/markdown;charset=utf-8' })
        const href = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = href
        link.download = `dsh-local-models-diagnose-${new Date().toISOString().slice(0, 10)}.md`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(href)
        setNotice({ kind: 'text', text: t('diag.downloaded', '诊断报告已下载') })
      }
      const diagnoseBar = h('div', { style: { ...css.row, marginBottom: '10px' } },
        h('button', { style: css.btn(false), onClick: runDiagnose }, t('diag.open', '诊断')),
        h('span', { style: css.mono }, t('diag.hint', '导出环境、模型参数与日志尾部，方便贴给维护者')),
      )
      const diagnoseBox = diagnosis
        ? h('div', { style: css.card },
            h('div', { style: css.row },
              h('div', { style: { flex: '1 1 auto' } }, t('diag.title', '诊断报告')),
              h('div', { style: { display: 'flex', gap: '8px' } },
                h('button', { style: css.btn(false), onClick: copyDiagnosis }, t('diag.copy', '复制')),
                h('button', { style: css.btn(false), onClick: downloadDiagnosis }, t('diag.download', '下载 .md')),
                h('button', { style: css.btn(false), onClick: () => setDiagnosis(null) }, t('diag.close', '关闭')),
              ),
            ),
            h('textarea', {
              readOnly: true,
              value: diagnosis.report,
              style: {
                marginTop: '10px',
                width: '100%',
                minHeight: '220px',
                resize: 'vertical',
                background: 'transparent',
                color: 'var(--dsw-alias-label-primary)',
                border: '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.35))',
                borderRadius: '6px',
                padding: '8px',
                fontSize: '12px',
                fontFamily: 'ui-monospace, monospace',
              },
            }),
          )
        : null

      // A profile whose host has no `llm-pi-ai` row cannot show these models in
      // the picker at all. Saying so is better than a card that looks healthy
      // and a menu that never lists it.
      const providerWarning = status?.provider?.ok === false
        ? h('div', { style: { ...css.mono, marginBottom: '10px' } },
            t('provider.profile', '这个 profile 无法自动接入模型选择器：{error}。模型仍可通过卡片上的 /v1 地址直接调用。', { error: status.provider.error }))
        : null

      // The one-click trial reports through `status`, like the runtime install:
      // the button returns immediately and this line carries the progress.
      const trialJob = status?.quickstart ?? null
      const trialRunning = trialJob?.state === 'running'
      const trialNote = trialJob
        ? trialRunning
          ? `${trialJob.stage}${trialJob.total ? ` ${mb(trialJob.received)} / ${mb(trialJob.total)}` : ''}`
          : trialJob.state === 'error'
            ? `失败：${trialJob.error}`
            : trialJob.stage
        : ''
      const runQuickstart = () => {
        setNotice(null)
        void call({ op: 'quickstart' }).then((result) => {
          if (!result?.ok) setNotice({ kind: 'error', text: result?.error ?? '启动失败' })
          refresh()
        })
      }

      const browser = picking
        ? h(FileBrowser, { onPick: pick, onClose: () => setPicking(false) })
        : null

      const preflight = pending
        ? h(Preflight, {
            result: pending,
            busy,
            onCancel: () => setPending(null),
            onConfirm: confirm,
          })
        : null

      const addButton = h('button', {
        style: css.btn(state.models.length === 0),
        onClick: () => { setNotice(null); setPending(null); setPicking(true) },
        disabled: busy,
      }, busy ? t('empty.loading', '读取中…') : t('empty.add', '添加本地模型'))

      if (state.models.length === 0) {
        return h('div', null,
          serverWarning,
          providerWarning,
          diagnoseBar,
          diagnoseBox,
          h('div', { style: css.empty },
            h('div', { style: { marginBottom: '16px' } }, t('empty.title', '还没有添加本地模型')),
            browser || pending ? null : addButton,
            // The whole point of a trial: one button, no decisions. It installs
            // the runtime when it is missing, then downloads and starts the
            // smallest catalog model, so a fresh install can answer in minutes.
            browser || pending ? null : h('div', { style: { marginTop: '10px' } },
              h('button', {
                style: css.btn(true),
                disabled: trialRunning,
                onClick: runQuickstart,
              }, trialRunning
                ? t('empty.trialBusy', '正在准备…')
                : t('empty.trial', '一键试用（自动装运行时 + 下载 Qwen3-0.6B + 启动）')),
              trialNote
                ? h('div', {
                    style: {
                      ...css.mono,
                      marginTop: '8px',
                      color: trialJob?.state === 'error'
                        ? 'var(--dsw-alias-label-error, #dc2626)'
                        : 'var(--dsw-alias-label-caption)',
                      wordBreak: 'break-all',
                    },
                  }, trialNote)
                : null,
            ),
          ),
          browser,
          preflight,
          noticeBar,
          h('p', { style: { ...css.mono, marginTop: '12px' } },
            t('empty.footnote', '选文件 → 读文件头 → 给出推荐参数 → 启动。')),
        )
      }

      return h('div', null,
        serverWarning,
        providerWarning,
        diagnoseBar,
        diagnoseBox,
        ...state.models.map((m) => {
          const live = (running.find((r) => r.id === m.id)) ?? null
          const busyThis = busyId === m.id
          // Thinking is on unless the disable flag is set; every piece of UI
          // below talks about "thinking", never about the flag.
          const thinkingOn = !m.launch?.disableThinking
          return h('div', { key: m.id, style: css.card },
            h('div', { style: css.row },
              h('div', { style: { minWidth: 0 } },
                h('div', { style: { fontWeight: 500 } }, m.name),
                h('div', { style: css.mono }, m.path),
                h('div', { style: { ...css.mono, marginTop: '4px' } },
                  // The file carries an internal architecture id (`qwen35`), not
                  // a product name; `archLabel` overrides what is shown.
                  (m.archLabel ?? (m.architecture
                    ? t('card.arch', '架构 {arch}', { arch: m.architecture })
                    : t('card.archUnknown', '架构 [—]')))
                  + ` · ${(m.sizeBytes / 1024 ** 3).toFixed(2)} GB`),
                live
                  ? h('div', { style: { ...css.mono, marginTop: '4px' } },
                      t('card.running', '运行中 · {endpoint}  (pid {pid})', { endpoint: live.endpoint, pid: live.pid }))
                  : null,
                // Why start would refuse, in the Host's own words. Without it
                // the button was simply disabled and the reason lived in a log.
                !live && status?.launchFailures?.[m.id]
                  ? h('div', {
                      style: {
                        ...css.mono,
                        marginTop: '4px',
                        color: 'var(--dsw-alias-label-error, #dc2626)',
                      },
                    }, t('card.noLaunch', '无法自动生成启动参数：{error}', { error: status.launchFailures[m.id] }))
                  : null,
                // Registration can fail on its own — a host without the
                // `llm-pi-ai` row, or a config write the editor rejected.
                !live && status?.providerIssues?.[m.id]
                  ? h('div', {
                      style: {
                        ...css.mono,
                        marginTop: '4px',
                        color: 'var(--dsw-alias-label-error, #dc2626)',
                      },
                    }, t('card.noProvider', '无法接入模型选择器：{error}', { error: status.providerIssues[m.id] }))
                  : null,
              ),
              h('div', { style: { display: 'flex', gap: '8px', flex: 'none' } },
                h('button', {
                  style: css.btn(!live),
                  disabled: busyThis || !status?.serverExeFound,
                  onClick: () => live ? stopModel(m.id) : startModel(m.id),
                }, busyThis
                  ? t('card.working', '处理中…')
                  : live ? t('card.stop', '停止') : t('card.start', '启动')),
                h('button', { style: css.btn(false), onClick: () => remove(m.id) }, t('card.delete', '删除')),
              ),
            ),

            // Context tiers live here rather than in the chat popover: that is
            // where a model's launch parameters belong, and it mirrors how
            // WorkBuddy exposes its ContextTable on its own settings page.
            (m.launch?.tiers ?? []).length
              ? h('div', { style: { marginTop: '10px' } },
                  h('div', { style: { ...css.mono, marginBottom: '6px' } },
                    t('card.context', '上下文窗口')
                    + (m.launch.maxContext
                      ? t('card.contextHint', '（显存够约 {max}K，模型原生 {native}K）', {
                          max: Math.round(m.launch.maxContext / 1024),
                          native: Math.round((m.launch.nativeContext ?? 0) / 1024),
                        })
                      : ''),
                  ),
                  h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } },
                    ...(m.launch.tiers).map((tier) => {
                      const active = tier === m.launch.contextSize
                      return h('button', {
                        key: tier,
                        style: {
                          ...css.tierChip,
                          background: active
                            ? 'var(--dsw-alias-accent-fill, #3b82f6)'
                            : 'transparent',
                          color: active
                            ? '#fff'
                            : 'var(--dsw-alias-label-primary)',
                        },
                        disabled: busyId === m.id,
                        onClick: () => setContext(m.id, tier),
                      },
                        `${(tier / 1024).toFixed(0)}K`,
                        active ? ' ✓' : '',
                      )
                    }),
                    // A hand-entered size has no chip in the ladder, so the row
                    // would show nothing selected. Give it one, so the current
                    // value is visible the same way a preset is.
                    m.launch.contextSize && !(m.launch.tiers ?? []).includes(m.launch.contextSize)
                      ? h('button', {
                          key: 'custom-active',
                          style: {
                            ...css.tierChip,
                            background: 'var(--dsw-alias-accent-fill, #3b82f6)',
                            color: '#fff',
                          },
                          disabled: busyId === m.id,
                          onClick: () => {
                            setCustomFor(m.id)
                            setCustomK(String(Math.round(m.launch.contextSize / 1024)))
                          },
                        }, `${(m.launch.contextSize / 1024).toFixed(1).replace(/\.0$/, '')}K ✓`)
                      : null,
                    // A free-form size, in K, for anything the ladder misses.
                    h('button', {
                      style: {
                        ...css.tierChip,
                        borderStyle: 'dashed',
                        background: customFor === m.id ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
                      },
                      disabled: busyId === m.id,
                      onClick: () => {
                        setCustomFor(customFor === m.id ? null : m.id)
                        setCustomK(String(Math.round((m.launch.contextSize ?? 0) / 1024)))
                      },
                    }, t('picker.custom', '自定义…')),
                  ),
                  customFor === m.id
                    ? h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px' } },
                        h('input', {
                          type: 'number',
                          min: '1',
                          step: '1',
                          value: customK,
                          autoFocus: true,
                          onChange: (event) => setCustomK(event.target.value),
                          onKeyDown: (event) => {
                            if (event.key === 'Enter') submitCustom(m.id)
                            if (event.key === 'Escape') { setCustomFor(null); setCustomK('') }
                          },
                          style: css.tierInput,
                        }),
                        h('span', { style: css.mono }, 'K'),
                        h('button', {
                          style: css.btn(false),
                          disabled: busyId === m.id,
                          onClick: () => submitCustom(m.id),
                        }, '确定'),
                        h('button', {
                          style: css.btn(false),
                          onClick: () => { setCustomFor(null); setCustomK('') },
                        }, '取消'),
                      )
                    : null,
                  live
                    ? h('div', { style: { ...css.mono, marginTop: '6px' } },
                        '模型运行中，改档位需重启后生效')
                    : null,

                  // Same shape as the 本地模型 row: a state word and a switch,
                  // where the switch means "the feature is on" rather than
                  // "the disable flag is set". Naming it after the disable flag
                  // read as a double negative next to a lit switch.
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px' } },
                    h('span', { style: { fontSize: '13px' } }, '思考'),
                    h('span', { style: css.mono }, thinkingOn ? '开启' : '关闭'),
                    h('span', { style: { flex: '1 1 auto' } }),
                    h('button', {
                      type: 'button',
                      role: 'switch',
                      'aria-checked': thinkingOn,
                      'aria-label': '思考',
                      disabled: busyId === m.id,
                      onClick: () => setThinking(m.id, thinkingOn),
                      style: {
                        position: 'relative',
                        flex: 'none',
                        width: '36px',
                        height: '20px',
                        borderRadius: '10px',
                        border: 'none',
                        padding: 0,
                        cursor: busyId === m.id ? 'default' : 'pointer',
                        background: thinkingOn
                          ? 'var(--dsw-alias-accent-fill, #3b82f6)'
                          : 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.35))',
                        transition: 'background 120ms ease',
                      },
                    }, h('span', {
                      style: {
                        position: 'absolute',
                        top: '2px',
                        left: '2px',
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        background: '#fff',
                        transform: thinkingOn ? 'translateX(16px)' : 'translateX(0)',
                        transition: 'transform 120ms ease',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.25)',
                      },
                    })),
                    h('span', { style: css.mono },
                      thinkingOn ? '关闭思考约省 80% token' : ''),
                  ),

                  // Vision needs the same visible state as thinking: once the
                  // preflight card is dismissed there was nothing telling the
                  // user whether a projector was attached.
                  (() => {
                    const active = Boolean(m.launch?.mmproj)
                    const available = Boolean(m.launch?.mmprojAvailable)
                    const projectorName = m.launch?.mmprojAvailable
                      ? m.launch.mmprojAvailable.split(/[\\/]/).pop()
                      : null
                    const canToggle = available || active
                    return h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' } },
                      h('span', { style: { fontSize: '13px' } }, '视觉'),
                      h('span', { style: css.mono },
                        active ? t('toggle.on', '开启') : canToggle ? t('toggle.off', '关闭') : t('toggle.none', '无投影器')),
                      h('span', { style: { flex: '1 1 auto' } }),
                      h('button', {
                        type: 'button',
                        role: 'switch',
                        'aria-checked': active,
                        'aria-label': '视觉',
                        disabled: busyId === m.id || !canToggle,
                        onClick: () => setProjector(m.id, !active),
                        style: {
                          position: 'relative',
                          flex: 'none',
                          width: '36px',
                          height: '20px',
                          borderRadius: '10px',
                          border: 'none',
                          padding: 0,
                          cursor: !canToggle ? 'default' : 'pointer',
                          opacity: canToggle ? 1 : 0.45,
                          background: active
                            ? 'var(--dsw-alias-accent-fill, #3b82f6)'
                            : 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.35))',
                          transition: 'background 120ms ease',
                        },
                      }, h('span', {
                        style: {
                          position: 'absolute',
                          top: '2px',
                          left: '2px',
                          width: '16px',
                          height: '16px',
                          borderRadius: '50%',
                          background: '#fff',
                          transform: active ? 'translateX(16px)' : 'translateX(0)',
                          transition: 'transform 120ms ease',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.25)',
                        },
                      })),
                      h('span', { style: css.mono }, projectorName ?? ''),
                    )
                  })(),

                  // LAN exposure. Off by default: a keyless server on 0.0.0.0 is
                  // reachable by every device on the network, so turning it on
                  // mints a key rather than asking the user to invent one.
                  (() => {
                    const on = Boolean(m.lanAccess)
                    const masked = status?.apiKeys?.[m.id] ?? null
                    const port = live?.port ?? m.port
                    const hosts = status?.lanAddresses ?? []
                    const shown = revealedKey?.id === m.id ? revealedKey.key : null
                    return h('div', { style: { marginTop: '8px' } },
                      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                        h('span', { style: { fontSize: '13px' } }, t('lan.title', '局域网')),
                        h('span', { style: css.mono }, on ? t('lan.on', '已开启') : t('lan.off', '仅本机')),
                        h('span', { style: { flex: '1 1 auto' } }),
                        h('button', {
                          type: 'button',
                          role: 'switch',
                          'aria-checked': on,
                          'aria-label': t('lan.aria', '局域网访问'),
                          disabled: busyId === m.id,
                          onClick: () => void setLan(m.id, !on),
                          style: {
                            position: 'relative',
                            flex: 'none',
                            width: '36px',
                            height: '20px',
                            borderRadius: '10px',
                            border: 'none',
                            padding: 0,
                            cursor: busyId === m.id ? 'default' : 'pointer',
                            background: on
                              ? 'var(--dsw-alias-accent-fill, #3b82f6)'
                              : 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.35))',
                            transition: 'background 120ms ease',
                          },
                        }, h('span', {
                          style: {
                            position: 'absolute',
                            top: '2px',
                            left: '2px',
                            width: '16px',
                            height: '16px',
                            borderRadius: '50%',
                            background: '#fff',
                            transform: on ? 'translateX(16px)' : 'translateX(0)',
                            transition: 'transform 120ms ease',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.25)',
                          },
                        })),
                        h('button', {
                          style: { ...css.btn(false), height: '26px', padding: '0 10px', fontSize: '12px' },
                          disabled: busyId === m.id,
                          onClick: () => void setLan(m.id, on, { regenerateKey: true }),
                        }, masked ? '重新生成密钥' : '生成密钥'),
                      ),

                      // Key state: the full value only right after it is minted,
                      // afterwards just the tail.
                      h('div', { style: { ...css.mono, marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                        h('span', null, 'API Key'),
                        shown
                          ? h('span', { style: { color: 'var(--dsw-alias-label-primary)', wordBreak: 'break-all' } }, shown)
                          : h('span', null, masked ?? '（未生成）'),
                        shown
                          ? h('button', {
                              style: { ...css.btn(false), height: '22px', padding: '0 8px', fontSize: '11px' },
                              onClick: () => {
                                void navigator.clipboard?.writeText(shown)
                                setNotice({ kind: 'info', text: t('notice.copied', '已复制到剪贴板') })
                              },
                            }, '复制')
                          : null,
                        shown
                          ? h('button', {
                              style: { ...css.btn(false), height: '22px', padding: '0 8px', fontSize: '11px' },
                              onClick: () => setRevealedKey(null),
                            }, '收起')
                          : null,
                      ),

                      // The addresses another device can actually use.
                      on && hosts.length
                        ? h('div', { style: { ...css.mono, marginTop: '6px' } },
                            ...hosts.map((ip) =>
                              h('div', { key: ip }, `http://${ip}:${port}/v1`)),
                            h('div', { style: { marginTop: '2px' } }, '请求头：Authorization: Bearer <上面的 Key>'),
                          )
                        : null,
                    )
                  })(),
                )
              : null,
          )
        }),
        h('div', { style: { marginTop: '16px' } }, browser || pending ? null : addButton),
        browser,
        preflight,
        noticeBar,
      )
    }

    /**
     * One catalog row. Split out of MarketTab so the three states (running,
     * downloaded, idle) can be rendered and checked on their own — the tab
     * itself needs a live fetch to leave its loading state.
     */
    function MarketRow(props) {
      const { entry, busy, rate, onDownload, onCancel, onRetry, budgetMiB } = props
      const progress = entry.progress
      const state = progress?.state
      const total = progress?.total || entry.bytes
      const received = progress?.received ?? 0
      const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0
      const tooBig = tooBigFor(total, budgetMiB)

      let action
      if (state === 'running') {
        action = h('button', { style: css.btn(false), onClick: () => onCancel(entry.alias) }, t('market.cancel', '取消'))
      } else if (entry.registered) {
        action = h('span', { style: css.badge('muted') }, t('market.registered', '已在列表'))
      } else if (entry.downloaded) {
        action = h('span', { style: css.badge('muted') }, t('market.downloaded', '已下载 · 未登记'))
      } else {
        action = h('button', {
          style: css.btn(true),
          disabled: busy,
          onClick: () => onDownload(entry.alias),
        }, busy ? t('market.submitting', '提交中…') : t('market.download', '下载'))
      }

      return h('div', { style: css.card },
        h('div', { style: css.row },
          h('div', { style: { minWidth: 0 } },
            h('div', { style: { fontWeight: 500 } }, entry.alias),
            h('div', { style: css.mono }, entry.repo + ' · ' + entry.file),
            h('div', { style: { ...css.mono, marginTop: '2px' } },
              (sizeText(entry.bytes) ?? '—')
              // The catalog note often repeats the size ("2.3 GB · 推荐起步");
              // the byte count above is authoritative, so strip the duplicate.
              // The Host also tags the sentence, because the note itself is Chinese
              // prose and an English panel cannot translate free text.
              + (catalogNote(entry) ? ' · ' + catalogNote(entry) : '')),
          ),
          action,
        ),
        tooBig
          ? h('div', { style: { ...css.mono, marginTop: '6px', color: 'var(--dsw-alias-label-warning, #d97706)' } },
              t('market.tooBig', '这个文件约 {size}，本机可用预算只有 {budget}，多半加载不起来（仍可下载，留给别的机器）', { size: sizeText(total) ?? '—', budget: budgetText(budgetMiB) }))
          : null,
        state === 'running'
          ? h('div', null,
              h('div', { style: css.track }, h('div', { style: { ...css.fill, width: percent + '%' } })),
              h('div', { style: { ...css.mono, marginTop: '6px' } },
                (sizeText(received) ?? '0 MB') + ' / ' + (sizeText(total) ?? '—')
                + ' · ' + percent + '%'
                + (rate ? ' · ' + rate : '')
                + (progress?.url ? ' · ' + progress.url.replace(/^https?:\/\//, '').slice(0, 40) : '')),
            )
          : null,
        state === 'error' && progress?.error
          ? h('div', { style: { ...css.mono, marginTop: '8px', color: 'var(--dsw-alias-label-error, #dc2626)' } },
              progress.error,
              progress.attempts?.length
                ? h('div', { style: { marginTop: '4px', opacity: 0.8 } },
                    t('market.attempts', '镜像尝试：{list}', { list: attemptText(progress.attempts) }))
                : null,
              (progress.mirrors?.length ?? 0) > 1
                ? h('button', {
                    style: { ...css.btn(false), marginTop: '6px' },
                    onClick: () => onRetry(entry.alias, progress.attempts?.length ?? 0),
                  }, t('market.retry', '换个镜像重试'))
                : null,
            )
          : null,
        state === 'cancelled'
          ? h('div', { style: { ...css.mono, marginTop: '8px' } }, t('market.cancelled', '已取消（再次下载会从断点续传）'))
          : null,
      )
    }

    // Mirrors fail in ways that matter: 403 means the mirror blocks this file,
    // 体积不符 means the CDN answered with an HTML error page behind a 200.
    // Naming the host turns "下载失败" into a decision the user can make.
    const attemptText = (list) => (list ?? []).slice(-3).map((a) => {
      const host = String(a.url ?? '').replace(/^https?:\/\//, '').split('/')[0]
      return host + ' → ' + a.error
    }).join('；')

    /**     * The marketplace tab: the same catalog install.sh offers, downloaded
     * mirror-first (HF_ENDPOINT → hf-mirror → ModelScope → huggingface).
     *
     * The host starts the transfer and returns immediately; this tab polls
     * `catalog` for progress so a 2.5 GB download never pins a request (or a
     * disabled button) open.
     */
    function MarketTab() {
      const [view, setView] = React.useState(null)
      const [busy, setBusy] = React.useState(null)
      const [notice, setNotice] = React.useState(null)
      // alias -> { at, bytes }: the rate needs a previous sample, not a clock.
      const samples = React.useRef(new Map())
      // What this machine can actually hold, so the market can warn before a
      // 20 GB download lands on a 12 GB card. The status op reports the same
      // budget the recommender uses.
      const [budgetMiB, setBudgetMiB] = React.useState(0)

      const refresh = React.useCallback(() => {
        void call({ op: 'catalog' }).then((r) => {
          if (r.ok) setView(r)
        })
      }, [])

      React.useEffect(() => {
        refresh()
      }, [refresh])

      React.useEffect(() => {
        void call({ op: 'status' }).then((r) => {
          if (r.ok) setBudgetMiB(Number(r.hardware?.vramMiB ?? 0))
        })
      }, [])

      const entries = view?.entries ?? []
      const jobs = view?.jobs ?? []
      const running = entries.some((e) => e.progress?.state === 'running')
        || jobs.some((job) => job.state === 'running')

      React.useEffect(() => {
        if (!running) return undefined
        const timer = setInterval(refresh, 1500)
        return () => clearInterval(timer)
      }, [running, refresh])

      /** Bytes per second for one running download, from the last two samples. */
      const rateText = (entry) => {
        const now = Date.now()
        const previous = samples.current.get(entry.alias)
        const received = entry.progress?.received ?? 0
        samples.current.set(entry.alias, { at: now, bytes: received })
        if (!previous) return null
        const seconds = (now - previous.at) / 1000
        const bytes = received - previous.bytes
        if (seconds <= 0 || bytes <= 0) return null
        return sizeText(bytes / seconds) + '/s'
      }

      const download = (alias, mirror = 0) => {
        setBusy(alias)
        setNotice(null)
        void call({ op: 'download', alias, mirror }).then((r) => {
          setBusy(null)
          if (!r.ok) setNotice({ kind: 'error', text: r.error })
          refresh()
        })
      }

      const cancel = (alias) => {
        samples.current.delete(alias)
        void call({ op: 'downloadCancel', alias }).then(() => refresh())
      }

      // ---- Hugging Face search: any GGUF repo, not just the built-in table --
      const [query, setQuery] = React.useState('')
      const [sort, setSort] = React.useState('downloads')
      const [searching, setSearching] = React.useState(false)
      const [results, setResults] = React.useState(null)
      const [searchError, setSearchError] = React.useState(null)
      const [openRepo, setOpenRepo] = React.useState(null)
      const [files, setFiles] = React.useState(null)

      const jobOf = (alias) => jobs.find((job) => job.alias === alias)

      const runSearch = (text) => {
        const value = String(text ?? query).trim()
        setSearching(true)
        setSearchError(null)
        setOpenRepo(null)
        setFiles(null)
        void call({ op: 'hfSearch', query: value, sort, limit: 20 }).then((r) => {
          setSearching(false)
          if (!r.ok) {
            setSearchError(r.error)
            setResults([])
            return
          }
          setResults(r.results ?? [])
        })
      }

      const toggleRepo = (repo) => {
        if (openRepo === repo) {
          setOpenRepo(null)
          setFiles(null)
          return
        }
        setOpenRepo(repo)
        setFiles({ loading: true, list: [] })
        void call({ op: 'hfFiles', repo }).then((r) => {
          if (!r.ok) {
            setFiles({ error: r.error, list: [] })
            return
          }
          setFiles(r)
        })
      }

      const downloadFile = (repo, file, bytes, mirror = 0) => {
        const alias = repo + '/' + file
        setBusy(alias)
        setNotice(null)
        void call({ op: 'downloadFile', repo, file, bytes, mirror }).then((r) => {
          setBusy(null)
          if (!r.ok) setNotice({ kind: 'error', text: r.error })
          refresh()
        })
      }

      const noticeBar = notice
        ? h('div', {
            style: {
              marginTop: '12px',
              fontSize: '13px',
              color: notice.kind === 'error'
                ? 'var(--dsw-alias-label-error, #dc2626)'
                : notice.kind === 'warn'
                  ? 'var(--dsw-alias-label-warning, #d97706)'
                  : 'var(--dsw-alias-label-caption)',
            },
          }, notice.text)
        : null

      /** One file inside an expanded repository, with its own progress. */
      const fileRow = (repo, file, job) => {
        const alias = repo + '/' + file.file
        const isRunning = job?.state === 'running'
        const total = job?.total || file.bytes
        const received = job?.received ?? 0
        const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0
        const rate = isRunning ? rateText({ alias, progress: job }) : null
        return h('div', {
          key: file.file,
          style: {
            paddingTop: '8px',
            marginTop: '8px',
            borderTop: '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.15))',
          },
        },
          h('div', { style: css.row },
            h('div', { style: { minWidth: 0 } },
              h('div', { style: css.mono }, file.file),
              h('div', { style: css.mono }, sizeText(file.bytes) ?? t('market.sizeUnknown', '体积未知')),
            ),
            isRunning
              ? h('button', { style: css.btn(false), onClick: () => cancel(alias) }, t('market.cancel', '取消'))
              : h('button', {
                  style: css.btn(true),
                  disabled: busy === alias,
                  onClick: () => downloadFile(repo, file.file, file.bytes),
                }, busy === alias ? t('market.submitting', '提交中…') : t('market.download', '下载')),
          ),
          isRunning
            ? h('div', null,
                h('div', { style: css.track }, h('div', { style: { ...css.fill, width: percent + '%' } })),
                h('div', { style: { ...css.mono, marginTop: '6px' } },
                  (sizeText(received) ?? '0 MB') + ' / ' + (sizeText(total) ?? '—')
                  + ' · ' + percent + '%'
                  + (rate ? ' · ' + rate : '')),
              )
            : null,
          job?.state === 'error' && job.error
            ? h('div', { style: { ...css.mono, marginTop: '6px', color: 'var(--dsw-alias-label-error, #dc2626)' } },
                job.error,
                job.attempts?.length
                  ? h('div', { style: { marginTop: '4px', opacity: 0.8 } },
                    t('market.attempts', '镜像尝试：{list}', { list: attemptText(job.attempts) }))
                  : null,
                (job.mirrors?.length ?? 0) > 1
                  ? h('button', {
                      style: { ...css.btn(false), marginTop: '6px' },
                      onClick: () => downloadFile(repo, file.file, file.bytes, job.attempts?.length ?? 0),
                    }, t('market.retry', '换个镜像重试'))
                  : null,
              )
            : null,
        )
      }

      if (!view) {
        return h('div', { style: css.empty }, t('market.loading', '正在读取模型目录…'))
      }

      return h('div', null,
        h('div', { style: { ...css.mono, marginBottom: '12px' } },
          t('market.dest', '下载到 {dir}', { dir: view.modelsDir }),
          h('br'),
          t('market.order', '镜像顺序：{hosts}', {
            hosts: view.mirrors.map((url) => {
              try { return new URL(url).host } catch { return url }
            }).join(' → '),
          }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '8px' } },
          h('input', {
            value: query,
            placeholder: t('market.searchPlaceholder', '搜索 Hugging Face 上的 GGUF 仓库，例如 qwen3 coder 14b'),
            onChange: (event) => setQuery(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter') runSearch(event.currentTarget.value)
            },
            style: {
              ...css.tierInput, width: 'auto', height: '32px', flex: '1 1 auto', fontSize: '13px',
            },
          }),
          h('select', {
            value: sort,
            onChange: (event) => setSort(event.target.value),
            style: { ...css.tierInput, width: 'auto', height: '32px', fontSize: '13px' },
          },
            h('option', { value: 'downloads' }, t('market.sortDownloads', '下载最多')),
            h('option', { value: 'likes' }, t('market.sortLikes', '点赞最多')),
            h('option', { value: 'lastModified' }, t('market.sortUpdated', '最近更新')),
          ),
          h('button', {
            style: css.btn(true),
            disabled: searching,
            onClick: () => runSearch(),
          }, searching ? t('market.searching', '搜索中…') : t('market.search', '搜索')),
        ),
        searchError
          ? h('div', {
              style: { ...css.mono, color: 'var(--dsw-alias-label-error, #dc2626)', marginBottom: '12px' },
            }, searchError)
          : null,
        results === null
          ? h('div', { style: { ...css.mono, marginBottom: '20px' } },
              t('market.searchHint', '可以展开仓库看全部 .gguf 文件，挑一个量化版本单独下载。'))
          : results.length === 0
            ? h('div', { style: { ...css.mono, marginBottom: '20px' } }, t('market.noResults', '没有匹配的 GGUF 仓库。'))
            : h('div', { style: { marginBottom: '20px' } },
                ...results.map((item) => {
                  const open = openRepo === item.repo
                  const list = open ? (files?.files ?? []) : []
                  return h('div', { key: item.repo, style: css.card },
                    h('button', {
                      style: {
                        ...css.row, background: 'transparent', border: 'none', padding: 0,
                        width: '100%', cursor: 'pointer', color: 'inherit', fontFamily: 'inherit',
                        textAlign: 'left',
                      },
                      onClick: () => toggleRepo(item.repo),
                    },
                      h('div', { style: { minWidth: 0 } },
                        h('div', { style: { fontWeight: 500 } }, item.repo),
                        h('div', { style: css.mono },
                          '↓ ' + compactCount(item.downloads) + ' · ♥ ' + compactCount(item.likes)
                          + (item.pipeline ? ' · ' + item.pipeline : '')),
                      ),
                      h('span', { style: css.mono }, open ? '▾' : '▸'),
                    ),
                    open
                      ? files?.loading
                        ? h('div', { style: { ...css.mono, marginTop: '10px' } }, t('market.readingFiles', '正在读取文件…'))
                        : files?.error
                          ? h('div', { style: { ...css.mono, marginTop: '10px', color: 'var(--dsw-alias-label-error, #dc2626)' } }, files.error)
                          : list.length === 0
                            ? h('div', { style: { ...css.mono, marginTop: '10px' } }, t('market.noGguf', '这个仓库里没有 .gguf 文件'))
                            : h('div', null, ...list.map((file) => fileRow(item.repo, file, jobOf(item.repo + '/' + file.file))))
                      : null,
                  )
                }),
              ),
        h('div', { style: { ...css.mono, marginBottom: '8px', marginTop: '4px' } }, t('market.builtin', '内置目录（离线可选）')),
        ...entries.map((entry) =>
          h(MarketRow, {
            key: entry.alias,
            entry,
            busy: busy === entry.alias,
            rate: entry.progress?.state === 'running' ? rateText(entry) : null,
            onDownload: download,
            onCancel: cancel,
            onRetry: download,
            budgetMiB,
          }),
        ),
        noticeBar,
      )
    }

    /**
     * Relay tab: point the plugin at any OpenAI-compatible endpoint and let the
     * Host write the provider row. Both the config write and the credential
     * write go through DSH services, so the new models appear in the picker
     * without a restart.
     */
    function RelayTab() {
      const [url, setUrl] = React.useState('')
      const [id, setId] = React.useState('devlain42')
      const [key, setKey] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [result, setResult] = React.useState(null)

      React.useEffect(() => {
        let alive = true
        void call({ op: 'status' }).then((next) => {
          if (!alive || !next?.relayUrl) return
          // Prefill only: whatever the user already typed wins.
          setUrl((current) => current || next.relayUrl)
        })
        return () => { alive = false }
      }, [])

      const submit = () => {
        if (busy) return
        setBusy(true)
        setResult(null)
        void call({ op: 'connect', url, id, key }).then((next) => {
          setBusy(false)
          setResult(next)
          if (next?.ok) setKey('')
        })
      }

      const inputStyle = { ...css.tierInput, width: 'auto', height: '32px', fontSize: '13px' }
      const field = (label, input, hint) =>
        h('div', { style: { marginBottom: '10px' } },
          h('div', { style: { ...css.mono, marginBottom: '4px' } }, label),
          input,
          hint ? h('div', { style: { ...css.mono, marginTop: '4px', marginBottom: 0 } }, hint) : null,
        )

      const verifyLine = !result?.ok ? null : result.verified
        ? h('div', { style: { color: 'var(--dsw-alias-label-success, #16a34a)', marginBottom: '6px' } },
            t('relay.verified', '验证通过：{model} → “{reply}”（{ms} ms{tokens}）', {
              model: result.verified.model,
              reply: result.verified.reply,
              ms: result.verified.ms,
              tokens: result.verified.tokens ? t('relay.verifiedTokens', '，{n} tokens', { n: result.verified.tokens }) : '',
            }),
          )
        : result.verifyError
          ? h('div', { style: { color: 'var(--dsw-alias-label-error, #dc2626)', marginBottom: '6px' } },
              t('relay.verifyFailed', '模型表已写入，但验证失败：{error}', { error: result.verifyError }),
            )
          : null

      const keptLine = !result?.ok || !result.keptFields?.length ? null
        : h('div', { style: { ...css.mono, marginBottom: '4px' } },
            t('relay.kept', '保留了旧配置里的 {fields}', { fields: result.keptFields.join(t('relay.listSep', '、')) }),
          )

      const outcome = !result ? null : result.ok
        ? h('div', { style: { marginTop: '12px' } },
            h('div', { style: { color: 'var(--dsw-alias-label-success, #16a34a)', marginBottom: '6px' } },
              t('relay.connected', '已接入 {models} 个模型（端点列出 {total} 条，跳过 {dropped} 条非对话模型）', {
                models: result.models, total: result.total, dropped: result.dropped,
              }),
            ),
            verifyLine,
            keptLine,
            h('div', { style: { ...css.mono, marginBottom: 0 } },
              t('relay.provider', '供应商 {id} · {baseURL}', { id: result.id, baseURL: result.baseURL }),
              h('br'),
              t('relay.keyVar', '密钥变量 {name}{state}', {
                name: result.keyEnv,
                state: result.keyStored ? t('relay.keyStored', '（已写入凭据库）') : t('relay.keyReused', '（未填写，沿用已有凭据）'),
              }),
              h('br'),
              t('relay.ready', '模型菜单里已经可以选了，不需要重启。'),
            ),
          )
        : h('div', { style: { color: 'var(--dsw-alias-label-error, #dc2626)', marginTop: '12px' } },
            String(result.error ?? t('relay.failed', '接入失败')),
          )

      return h('div', null,
        h('div', { style: { ...css.mono, marginBottom: '12px' } },
          t('relay.intro', '把一个 OpenAI 兼容端点写成供应商：读它的 /models，过滤非对话模型，写入 llm-pi-ai，保存密钥，再打一次真实对话确认能用。'),
        ),
        field(t('relay.url', '地址'), h('input', {
          value: url,
          placeholder: 'https://dev.lain42.top/relay/v1',
          onChange: (event) => setUrl(event.target.value),
          onKeyDown: (event) => { if (event.key === 'Enter') submit() },
          style: inputStyle,
        }), t('relay.urlHint', '不带 /v1 也可以，插件会补上。')),
        field(t('relay.id', '供应商 id'), h('input', {
          value: id,
          placeholder: 'devlain42',
          onChange: (event) => setId(event.target.value),
          style: inputStyle,
        }), t('relay.idHint', '写进配置的键名；密钥变量自动取 <ID>_API_KEY。')),
        field(t('relay.key', '密钥'), h('input', {
          value: key,
          type: 'password',
          placeholder: t('relay.keyPlaceholder', '留空则沿用凭据库里已有的 <ID>_API_KEY'),
          onChange: (event) => setKey(event.target.value),
          onKeyDown: (event) => { if (event.key === 'Enter') submit() },
          style: inputStyle,
        }), t('relay.keyHint', '只写进凭据库，配置文件里只出现变量名。')),
        h('button', { style: css.btn(true), disabled: busy, onClick: submit },
          busy ? t('relay.busy', '正在接入…') : t('relay.connect', '接入'),
        ),
        outcome,
      )
    }

    /** Sell the local models: one key per customer, enforced by the proxy. */
    function SaleTab() {
      const [sale, setSale] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const [label, setLabel] = React.useState('')
      const [credits, setCredits] = React.useState('')
      const [rpm, setRpm] = React.useState('')
      const [quota, setQuota] = React.useState('')
      const [daily, setDaily] = React.useState('')
      // Cap on requests this key may hold open at once (0 = no cap).
      const [concurrent, setConcurrent] = React.useState('')
      const [allow, setAllow] = React.useState('')
      // Days are the seller-friendly form; empty keeps the key permanent.
      const [expiryDays, setExpiryDays] = React.useState('')
      const [restoreOpen, setRestoreOpen] = React.useState(false)
      const [restoreText, setRestoreText] = React.useState('')
      const [invite, setInvite] = React.useState(null)
      // A statement is a file the seller hands over, not a screen they read.
      const [statement, setStatement] = React.useState(null)
      const [publicUrl, setPublicUrl] = React.useState('')
      // The seller's own top-up instructions, printed by the 402 and /account.
      const [saleNote, setSaleNote] = React.useState('')
      const [fresh, setFresh] = React.useState(null)
      const [topupNote, setTopupNote] = React.useState('')
      const [pricing, setPricing] = React.useState({ input: '', output: '' })
      const [swapSec, setSwapSec] = React.useState('')
      const [ledger, setLedger] = React.useState([])
      const [report, setReport] = React.useState(null)
      // Who needs a message today: money gone, deadline passing, or silence.
      const [follow, setFollow] = React.useState([])
      const [corsText, setCorsText] = React.useState('')
const [queueText, setQueueText] = React.useState('')
      const [buyNote, setBuyNote] = React.useState('')
      const [plansText, setPlansText] = React.useState('')
      const [notifyUrl, setNotifyUrl] = React.useState('')
      const [digestAt, setDigestAt] = React.useState('')
      const [notifyFormat, setNotifyFormat] = React.useState('json')
      const [orders, setOrders] = React.useState([])
      // One paragraph for the morning: today's numbers and who is waiting.
      const [brief, setBrief] = React.useState(null)
      // Last minute, one bucket per second: a burst and a trickle look different
      // here long before they look different in the ledger.
      const [traffic, setTraffic] = React.useState(null)
      // Result of the sell-side self-check: one real call, then rolled back.
      const [smoke, setSmoke] = React.useState(null)
      const [smoking, setSmoking] = React.useState(false)

      const refresh = React.useCallback(() => {
        void call({ op: 'sale' }).then((r) => {
          if (r.ok) setSale(r.sale)
        })
        void call({ op: 'saleLedger', limit: 20 }).then((r) => {
          if (r.ok) setLedger(r.entries ?? [])
        })
        void call({ op: 'saleReport' }).then((r) => {
          if (r.ok) setReport(r.report)
        })
        void call({ op: 'saleFollowUps' }).then((r) => {
          if (r.ok) setFollow(r.list ?? [])
        })
        void call({ op: 'saleBrief' }).then((r) => {
          if (r.ok) setBrief(r.brief)
        })
        void call({ op: 'saleOrders' }).then((r) => {
          if (r.ok) setOrders(r.orders ?? [])
        })
      }, [])

      // One second is short enough to watch, long enough not to flood the host.
      React.useEffect(() => {
        let alive = true
        const tick = () => {
          void call({ op: 'saleLive', seconds: 60 }).then((r) => {
            if (alive && r.ok) setTraffic(r)
          })
        }
        tick()
        const timer = setInterval(tick, 1000)
        return () => {
          alive = false
          clearInterval(timer)
        }
      }, [])

      React.useEffect(() => {
        refresh()
        const timer = setInterval(refresh, 5000)
        return () => clearInterval(timer)
      }, [refresh])

      // Prefill once: whatever the user has typed afterwards wins.
      React.useEffect(() => {
        if (sale?.publicUrl) setPublicUrl((current) => current || sale.publicUrl)
      }, [sale?.publicUrl])

      React.useEffect(() => {
        if (sale?.topupNote) setSaleNote((current) => current || sale.topupNote)
      }, [sale?.topupNote])

      React.useEffect(() => {
        if (sale?.queue) setQueueText((current) => current || String(sale.queue.max ?? 0))
      }, [sale?.queue?.max])

      React.useEffect(() => {
        if (sale?.swapIdleMs !== undefined) setSwapSec((current) => current || String(Math.round(Number(sale.swapIdleMs) / 1000)))
      }, [sale?.swapIdleMs])

      React.useEffect(() => {
        if (sale?.buy?.note) setBuyNote((current) => current || sale.buy.note)
        if (sale?.buy?.plans?.length) {
          setPlansText((current) => current || sale.buy.plans.map((one) => one.credits + ':' + one.yuan).join(', '))
        }
      }, [sale?.buy?.note, sale?.buy?.plans])

      React.useEffect(() => {
        if (sale?.notify?.url) setNotifyUrl((current) => current || sale.notify.url)
        if (sale?.notify?.format) setNotifyFormat(sale.notify.format)
      }, [sale?.notify?.url, sale?.notify?.format])

      React.useEffect(() => {
        if (sale?.digest?.at) setDigestAt((current) => current || sale.digest.at)
      }, [sale?.digest?.at])

      const toggle = () => {
        setBusy(true)
        setNotice(null)
        void call({ op: 'saleEnable', enable: !sale?.enabled }).then((r) => {
          setBusy(false)
          if (r.ok) setSale(r.sale)
          else setNotice(r.error ?? t('sale.errEnable', '开启失败'))
        })
      }

      const saveBuy = (enabled) => {
        setBusy(true)
        void call({ op: 'saleBuySet', enabled, note: buyNote, plans: plansText }).then((r) => {
          setBusy(false)
          if (!r.ok) return setNotice(r.error ?? t('sale.errSave', '保存失败'))
          setSale(r.sale)
          setNotice(enabled
            ? t('sale.buyOpen', '自助购买已开放：客户打开 /buy 下单')
            : t('sale.buyClosed', '自助购买已关闭'))
        })
      }

      const confirmOrder = (id) => {
        setBusy(true)
        void call({ op: 'saleOrderConfirm', id }).then((r) => {
          setBusy(false)
          if (!r.ok) return setNotice(r.error ?? t('sale.errConfirm', '确认失败'))
          setSale(r.sale)
          setNotice(t('sale.orderConfirmed', '订单 {id} 已确认，密钥等客户到 /buy 查询时显示一次', { id }))
        })
      }

      const cancelOrder = (id) => {
        setBusy(true)
        void call({ op: 'saleOrderCancel', id }).then((r) => {
          setBusy(false)
          if (!r.ok) return setNotice(r.error ?? t('sale.errCancel', '取消失败'))
          setSale(r.sale)
          setNotice(t('sale.orderCancelled', '订单 {id} 已取消', { id }))
        })
      }

      const toggleTrial = () => {
        setBusy(true)
        void call({ op: 'saleTrialSet', enabled: !sale?.trial?.enabled }).then((r) => {
          setBusy(false)
          if (r.ok) setSale(r.sale)
          else setNotice(r.error ?? t('sale.errTrial', '切换试用失败'))
        })
      }

      const resetTrials = () => {
        void call({ op: 'saleTrialReset' }).then((r) => {
          if (r.ok) setSale(r.sale)
        })
      }

      const create = () => {
        setBusy(true)
        setNotice(null)
        setFresh(null)
        // Empty means unmetered; a number caps what this key may spend.
        const balanceCap = credits.trim() === '' ? null : Number(credits)
        const limit = rpm.trim() === '' ? 0 : Number(rpm)
        // Spend cap for one billing period; reset by 「归零」 when the period rolls over.
        const periodQuota = quota.trim() === '' ? null : Number(quota)
        // Spend cap per day: the plugin rolls it over itself at local midnight.
        const dayQuota = daily.trim() === '' ? null : Number(daily)
        const inFlight = concurrent.trim() === '' ? 0 : Number(concurrent)
        // `local/*` is what a seller actually types; the host turns it into a regex.
        const allowed = allow.split(',').map((one) => one.trim()).filter(Boolean)
        void call({ op: 'saleKeyCreate', label, credits: balanceCap, rpm: limit, quota: periodQuota, dailyQuota: dayQuota, concurrency: inFlight, models: allowed, days: expiryDays }).then((r) => {
          setBusy(false)
          if (!r.ok) return setNotice(r.error ?? t('sale.errCreate', '创建失败'))
          setSale(r.sale)
          setFresh(r.key)
          setLabel('')
          setCredits('')
          setRpm('')
          setQuota('')
          setDaily('')
          setConcurrent('')
          setAllow('')
        })
      }

      const drop = (entry) => {
        void call({ op: 'saleKeyDelete', id: entry.id }).then((r) => {
          if (r.ok) setSale(r.sale)
        })
      }

      const flip = (entry) => {
        void call({ op: 'saleKeyToggle', id: entry.id, disabled: !entry.disabled }).then((r) => {
          if (r.ok) setSale(r.sale)
        })
      }

      // Rotating keeps the customer: same id, same balance, new secret.
      const rotate = (entry) => {
        void call({ op: 'saleKeyRotate', id: entry.id }).then((r) => {
          if (!r.ok) return setNotice(r.error ?? t('sale.errRotate', '换密钥失败'))
          setSale(r.sale)
          setFresh(r.key)
          setNotice(t('sale.rotated', '已换新密钥：{label} 的旧密钥立即失效，余额与用量不变。', {
            label: entry.label || t('sale.unnamed', '未命名'),
          }))
        })
      }
      const resetQuota = (entry) => {
        void call({ op: 'saleKeyReset', id: entry.id }).then((r) => {
          if (r.ok) setSale(r.sale)
          else setNotice(r.error ?? t('sale.errReset', '归零失败'))
        })
      }

      const topUp = (entry, add) => {
        void call({ op: 'saleKeyCredit', id: entry.id, add, note: topupNote }).then((r) => {
          if (r.ok) setSale(r.sale)
          else setNotice(r.error ?? t('sale.errTopup', '充值失败'))
        })
      }

      const savePublicUrl = () => {
        setBusy(true)
        void call({ op: 'salePublic', url: publicUrl }).then((r) => {
          setBusy(false)
          if (r.ok) setSale(r.sale)
          else setNotice(r.error ?? t('sale.errPublic', '保存地址失败'))
        })
      }

      // A shop ceiling, separate from per-key concurrency: five keys from one
      // customer must not become five parallel calls on a single GPU.
      const saveQueue = () => {
        void call({ op: 'saleQueueSet', max: Number(queueText) }).then((r) => {
          if (!r.ok) return setNotice(r.error ?? t('sale.errQueue', '设置失败'))
          setSale(r.sale)
          setNotice(t('sale.queueSet', '同时在途上限：{value}', {
            value: r.sale.queue.max || t('sale.unlimited', '不限'),
          }))
        })
      }
      // One real call through the sale port, then the temporary key is deleted.
      const runSmoke = () => {
        setSmoking(true)
        setSmoke(null)
        void call({ op: 'saleSmoke' }).then((r) => {
          setSmoking(false)
          if (!r.ok && !r.steps) return setNotice(r.error ?? t('sale.errSmoke', '自检失败'))
          setSmoke({ ok: r.ok, steps: r.steps ?? [], credits: r.credits })
          setNotice(r.ok ? t('sale.smokePass', '自检通过') : t('sale.smokeFail', '自检有一项没过'))
          refresh()
        })
      }
      // Cross-site access is opt-in: a public port answering '*' to every site
      // lets any page spend a key that leaks.
      const saveCors = () => {
        void call({ op: 'saleCorsSet', origins: corsText }).then((r) => {
          if (!r.ok) return setNotice(r.error ?? t('sale.errCors', '设置失败'))
          setSale(r.sale)
          setNotice(t('sale.corsSet', '跨域来源：{value}', {
            value: r.sale.cors || t('sale.corsNone', '不允许浏览器直接调用'),
          }))
        })
      }
      // The seller should not have to poll for orders: one POST to whatever
      // their phone already listens to (Bark, ntfy, Server酱, a tiny script).
      const saveNotify = (test) => {
        setBusy(true)
        setNotice(null)
        void call({ op: 'saleNotifySet', url: notifyUrl.trim(), format: notifyFormat, test: Boolean(test) }).then((r) => {
          setBusy(false)
          if (!r.ok) return setNotice(r.error ?? t('sale.errNotify', '设置失败'))
          setSale((current) => (current ? { ...current, notify: r.notify } : current))
          if (test) {
            const last = r.sample ?? r.notify?.last
            setNotice(last?.ok
              ? t('sale.notifyOk', '通知已发出（HTTP {status}，{ms} ms）', { status: last.status, ms: last.ms })
              : t('sale.notifyBad', '通知没发出去：{error}', { error: last?.error || 'no error text' }))
            return
          }
          setNotice(notifyUrl.trim()
            ? t('sale.notifySaved', '新订单会通知到 {url}（{format}）', { url: notifyUrl.trim(), format: notifyFormat })
            : t('sale.notifyCleared', '已关闭新订单通知'))
        })
      }

      // Same channel as the order webhook: one URL, two kinds of noise the
      // seller actually wants.
      const saveDigest = (test) => {
        setBusy(true)
        setNotice(null)
        void call({ op: 'saleDigestSet', at: digestAt.trim(), test: Boolean(test) }).then((r) => {
          setBusy(false)
          if (!r.ok) return setNotice(r.error ?? t('sale.errDigest', '设置失败'))
          setSale((current) => (current ? { ...current, digest: r.digest } : current))
          if (test) {
            const last = r.sent
            setNotice(last?.ok
              ? t('sale.digestSent', '简报已发出（HTTP {status}，{ms} ms）', { status: last.status, ms: last.ms })
              : t('sale.digestBad', '简报没发出去：{error}', { error: last?.error || t('sale.digestNoHook', '还没有通知地址') }))
            return
          }
          setNotice(r.digest?.at
            ? t('sale.digestSaved', '每天 {at} 把当日简报推到通知地址', { at: r.digest.at })
            : t('sale.digestCleared', '已关闭每日简报'))
        })
      }

      const digestNow = () => {
        setBusy(true)
        setNotice(null)
        void call({ op: 'saleDigestNow' }).then((r) => {
          setBusy(false)
          if (!r.ok) return setNotice(r.error ?? t('sale.errDigest', '设置失败'))
          setSale((current) => (current ? { ...current, digest: r.digest } : current))
          const last = r.sent
          setNotice(last?.ok
            ? t('sale.digestSent', '简报已发出（HTTP {status}，{ms} ms）', { status: last.status, ms: last.ms })
            : t('sale.digestBad', '简报没发出去：{error}', { error: last?.error || t('sale.digestNoHook', '还没有通知地址') }))
        })
      }

      const toggleAutoStart = () => {
        setBusy(true)
        void call({ op: 'saleAutoStartSet', enabled: !sale?.autoStart }).then((r) => {
          setBusy(false)
          if (r.ok) setSale(r.sale)
          else setNotice(r.error ?? t('sale.errModify', '修改失败'))
        })
      }
      // Keeps the shop up when the model dies on its own; a deliberate stop is
      // never resurrected.
      const toggleAutoRestart = () => {
        setBusy(true)
        void call({ op: 'autoRestartSet', enabled: !sale?.restart?.auto }).then((r) => {
          setBusy(false)
          if (r.ok) {
            refresh()
            setNotice(t('sale.restartSaved', '崩溃自动重启：{state}', {
              state: r.autoRestart ? t('sale.on', '开') : t('sale.off', '关'),
            }))
          } else setNotice(r.error ?? t('sale.errModify', '修改失败'))
        })
      }

      // Seconds are what a seller thinks in; the plugin stores milliseconds.
      const saveSwap = () => {
        const sec = Number(swapSec === '' ? 0 : swapSec)
        if (!Number.isFinite(sec) || sec < 0) return setNotice(t('sale.swapBad', '让位阈值要是不小于 0 的秒数（0 = 永不换下）'))
        setBusy(true)
        void call({ op: 'saleSwapSet', idleMs: Math.round(sec * 1000) }).then((r) => {
          setBusy(false)
          if (!r.ok) return setNotice(r.error ?? t('sale.errModify', '修改失败'))
          setSale(r.sale)
          setNotice(t('sale.swapSaved', '空闲让位：{state} · 阈值 {sec} 秒', {
            state: r.sale?.swapIdleMs > 0 ? t('sale.on', '开') : t('sale.off', '关'),
            sec: Math.round(Number(r.sale?.swapIdleMs ?? 0) / 1000),
          }))
        })
      }

      const saveSaleNote = () => {
        setBusy(true)
        void call({ op: 'saleTopupSet', note: saleNote }).then((r) => {
          setBusy(false)
          if (r.ok) { setSale(r.sale); setNotice(t('sale.noteSaved', '充值说明已保存')) }
          else setNotice(r.error ?? t('sale.errNote', '保存说明失败'))
        })
      }

      const savePricing = () => {
        setBusy(true)
        void call({ op: 'salePricing', input: Number(pricing.input), output: Number(pricing.output) }).then((r) => {
          setBusy(false)
          if (r.ok) setSale(r.sale)
          else setNotice(r.error ?? t('sale.errPrice', '保存价格失败'))
        })
      }

      const keys = sale?.keys ?? []
      const tokenText = (entry) => t('sale.tokenText', '{calls} 次 · {tokens} tokens', {
        calls: entry.requests, tokens: entry.promptTokens + entry.completionTokens,
      })
      const money = (value) => (value == null ? t('sale.unlimited', '不限') : Number(value).toFixed(6))
      const exportCsv = () => {
        void call({ op: 'saleExport' }).then((r) => {
          if (!r.ok) return setNotice(r.error ?? t('sale.errExport', '导出失败'))
          const blob = new Blob([r.csv], { type: 'text/csv;charset=utf-8' })
          const href = URL.createObjectURL(blob)
          const link = document.createElement('a')
          link.href = href
          link.download = r.filename
          document.body.appendChild(link)
          link.click()
          document.body.removeChild(link)
          URL.revokeObjectURL(href)
          setNotice(t('sale.exported', '已导出 {rows} 行', { rows: r.rows }))
        })
      }

      // The whole shop in one file: keys (hashes), balances, top-ups, ledger.
      // Restoring is a textarea, not a file picker: the panel has no file
      // access, and a pasted backup is easier to inspect before it lands.
      const restoreBackup = () => {
        setBusy(true)
        void call({ op: 'saleRestore', json: restoreText }).then((r) => {
          setBusy(false)
          if (!r.ok) return setNotice(r.error ?? t('sale.errImport', '导入失败'))
          setSale(r.sale)
          setRestoreText('')
          setRestoreOpen(false)
          setNotice(t('sale.restored', '已恢复 {added} 把密钥（共 {keys} 把）· {topups} 笔收款{extra}', {
            added: r.added,
            keys: r.keys,
            topups: r.topups,
            extra: (r.pricing ? t('sale.restoredPrice', ' · 价格已恢复') : '')
              + (r.trial ? t('sale.restoredTrial', ' · 试用设置已恢复') : ''),
          }))
        })
      }
      const backupAll = () => {
        void call({ op: 'saleBackup' }).then((r) => {
          if (!r.ok) return setNotice(r.error ?? t('sale.errBackup', '备份失败'))
          const blob = new Blob([r.json], { type: 'application/json;charset=utf-8' })
          const href = URL.createObjectURL(blob)
          const link = document.createElement('a')
          link.href = href
          link.download = r.filename
          document.body.appendChild(link)
          link.click()
          document.body.removeChild(link)
          URL.revokeObjectURL(href)
          setNotice(t('sale.backedUp', '已备份 {keys} 把密钥、{ledger} 条流水（{kb} KB）', {
            keys: r.keys, ledger: r.ledger, kb: (r.bytes / 1024).toFixed(0),
          }))
        })
      }

      // Eight levels: enough to read a trend, few enough to stay one column wide.
      const SPARK = '▁▂▃▄▅▆▇█'
      const sparkline = (series) => {
        if (!series?.length) return ''
        const peak = Math.max(...series.map((p) => Number(p.credits) || 0), 1e-9)
        return series.map((p) => {
          const level = Math.min(SPARK.length - 1, Math.round((Number(p.credits) || 0) / peak * (SPARK.length - 1)))
          return SPARK[level]
        }).join('')
      }

      const reportText = !report
        ? ''
        : [
            t('sale.reportToday', '今日 {calls} 次调用 · {tokens} tokens · {credits} 积分', {
              calls: report.today.calls, tokens: report.today.tokens, credits: Number(report.today.credits).toFixed(6),
            }),
            t('sale.reportTotal', ' · 累计 {calls} 次 / {credits} 积分', {
              calls: report.total.calls, credits: Number(report.total.credits).toFixed(6),
            }),
            report.top.length ? ` · Top ${report.top[0].label} ${Number(report.top[0].credits).toFixed(6)}` : '',
          ].join('')

      // A customer says 'it just does not work'; the ledger has no row because
      // nothing was billed. This line names the codes instead of the prompt.
      const failText = !sale?.failures
        ? ''
        : sale.failures.total === 0
          ? t('sale.failNone', '最近 1 小时没有失败的调用')
          : t('sale.failLine', '最近 1 小时失败 {total} 次（{list}）', {
              total: sale.failures.total,
              list: sale.failures.byCode.map((one) => one.code + ' × ' + one.n).join(' · '),
            })
      // A fresh install is a wall of inputs; the checklist says which square is
      // still empty. It is computed on the host from the same state the tab
      // renders, so it cannot claim something the panel contradicts.
      const readiness = sale?.readiness
      const readyBlock = !readiness?.steps?.length ? null : readiness.done >= readiness.total
        ? h('div', { style: { ...css.mono, marginBottom: '12px' } },
            t('sale.readyAll', '开店清单：全部就绪（{total} 项）', { total: readiness.total }))
        : h('div', { style: { ...css.card, marginBottom: '12px' } },
            h('div', { style: { ...css.mono, marginBottom: '6px' } },
              t('sale.readyTitle', '开店清单 {done}/{total}', { done: readiness.done, total: readiness.total })),
            ...readiness.steps.map((step) => h('div', {
              key: step.key,
              style: {
                fontSize: '12px',
                lineHeight: '1.7',
                color: step.done
                  ? 'var(--dsw-alias-label-secondary, #6b7280)'
                  : 'var(--dsw-alias-label-warning, #d97706)',
              },
            }, (step.done ? '✓ ' : '✗ ') + t('sale.ready.' + step.key, step.key)
              + (step.done ? '' : ' · ' + t('sale.ready.hint.' + step.key, '')))),
          )
      const freshLine = !fresh ? null : h('div', { style: { ...css.mono, marginTop: '8px', wordBreak: 'break-all' } },
        t('sale.freshKey', '新密钥（只显示这一次）：{key}', { key: fresh }),
        h('br'),
        t('sale.freshHint', '把它发给客户；插件只存哈希，丢了只能重新建一把。'),
      )

      /**
       * The text a seller actually pastes into WeChat. Kept next to the panel
       * so the price and the URL in it cannot drift from what the proxy enforces.
       */
      const inviteFor = (key, label, pricing) => {
        const base = sale?.publicUrl || (sale?.urls ?? [])[0] || `http://127.0.0.1:${sale?.port ?? 8890}/v1`
        const price = pricing ?? sale?.pricing ?? { input: 1.5, output: 6 }
        const model = sale?.keys?.find((k) => k.models?.length)?.models?.[0] ?? 'local/…'
        const shown = key ?? t('sale.keyHidden', 'sk-（创建时显示一次）')
        return [
          t('sale.inviteTitle', '模型接口（{label}）：', { label: label || t('sale.customer', '客户') }),
          '',
          '```',
          `BASE_URL=${base}`,
          `API_KEY=${shown}`,
          '```',
          '',
          t('sale.inviteCurl', 'curl 试一下（一行就够）：'),
          '',
          '```bash',
          `curl -X POST ${base}/chat/completions -H 'authorization: Bearer ${shown}' -H 'content-type: application/json' -d '{"model":"${model}","messages":[{"role":"user","content":"你好"}]}'`,
          '```',
          '',
          t('sale.invitePrice', '计费：输入 {input} 积分 / 百万 token，输出 {output} 积分 / 百万 token（1 元 = 10 积分）。', {
            input: price.input, output: price.output,
          }),
          t('sale.inviteCompat', 'OpenAI 兼容：base_url 填 BASE_URL、api_key 填 API_KEY，SDK 不用改。'),
          t('sale.inviteHeaders', '响应头 x-sale-credits 是本次花费、x-sale-balance 是剩余积分；GET /v1/me 查余额与用量。'),
          t('sale.inviteRate', '有速率限制时，响应头 x-ratelimit-limit / x-ratelimit-remaining / x-ratelimit-reset 告诉你还能打多少、多久恢复；429 另带 retry-after。'),
          t('sale.inviteStatement', '对账：GET /v1/statement 直接返回这份对账单（Markdown），或者打开 /account 粘贴密钥自助查看。'),
          sale?.topupNote
            ? t('sale.inviteTopupNote', '充值：{note}', { note: sale.topupNote })
            : t('sale.inviteTopupPlain', '充值：联系卖家（余额不足时接口会返回 402 并附上充值方式）'),
        ].join('\n')
      }

      // "剩 3 天" reads better than a timestamp, and "已过期" must be loud:
      // the customer already got 403 by the time the seller opens this panel.
      // One short label per follow-up reason; the sentence itself comes from the host.
      const FOLLOW_LABELS = {
        order_stale: t('sale.followOrder', '下单未付款'),
        broke: t('sale.followBroke', '余额用完'),
        expired: t('sale.followExpired', '已到期'),
        quota_done: t('sale.followQuota', '额度用完'),
        expiring: t('sale.followExpiring', '快到期'),
        low_credits: t('sale.followLow', '余额偏低'),
        idle: t('sale.followIdle', '两周没调用'),
        never_used: t('sale.followNever', '建好还没用过'),
      }

      const expiryText = (entry) => {
        if (!entry.expiresAt) return t('sale.forever', '永久')
        const left = Math.ceil((Number(entry.expiresAt) - Date.now()) / 86400000)
        return left > 0 ? t('sale.daysLeft', '剩 {days} 天', { days: left }) : t('sale.expired', '已过期')
      }

      const extend = (entry, days) => {
        void call({ op: 'saleKeyExpire', id: entry.id, days }).then((r) => {
          if (!r?.ok) return setNotice(r?.error || t('sale.errExtend', '续期失败'))
          setSale(r.sale)
          setNotice(days === 0
            ? t('sale.madeForever', '已改为永久')
            : t('sale.extended', '已延长 {days} 天', { days }))
        })
      }

      const copyText = (text) => {
        // Older webviews ship no clipboard API; the textarea stays selectable.
        const clip = typeof navigator === 'undefined' ? null : navigator.clipboard
        if (!clip || typeof clip.writeText !== 'function') {
          return setNotice(t('sale.noClipboard', '浏览器没有剪贴板权限，请手动选中上面的文本复制'))
        }
        void clip.writeText(text).then(
          () => setNotice(t('sale.copied', '接入说明已复制')),
          () => setNotice(t('sale.copyFailed', '复制失败，请手动选中文本')),
        )
      }

      const keyRow = (entry) => h('div', { key: entry.id, style: css.row },
        h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
          h('div', null, entry.label || t('sale.unnamed', '未命名')),
          h('div', { style: css.mono }, t('sale.rowMeta', '{prefix}… · {usage} · 余额 {balance}', {
            prefix: entry.prefix, usage: tokenText(entry), balance: money(entry.credits),
          })),
          h('div', { style: css.mono }, [
            entry.rpm ? t('sale.rpmLimit', '限 {n} 次/分', { n: entry.rpm }) : t('sale.noRpmLimit', '不限速'),
            // Live count first: seeing 2/2 explains a 429 without a log dive.
            entry.concurrency
              ? t('sale.concurrency', ' · 并发 {live}/{max}', { live: entry.inflight ?? 0, max: entry.concurrency })
              : entry.inflight
                ? t('sale.inflight', ' · 在途 {n}', { n: entry.inflight })
                : '',
            ` · ${expiryText(entry)}`,
            t('sale.lastCost', ' · 上次 {credits} 积分', { credits: Number(entry.lastCost ?? 0).toFixed(6) }),
            entry.lastCost && entry.credits != null
              ? t('sale.runsLeft', ' · 约还能跑 {n} 次', {
                  n: Math.floor(Number(entry.credits) / Math.max(entry.lastCost, 1e-9)),
                })
              : '',
            entry.quota == null
              ? ''
              : t('sale.periodQuota', ' · 本周期 {spent} / {quota} 积分', {
                  spent: Number(entry.spent ?? 0).toFixed(6), quota: Number(entry.quota).toFixed(6),
                }),
            entry.dailyQuota == null
              ? ''
              : t('sale.dayQuota', ' · 今日 {spent} / {quota} 积分（{day}）', {
                  spent: Number(entry.dailySpent ?? 0).toFixed(6),
                  quota: Number(entry.dailyQuota).toFixed(6),
                  day: entry.dailyDay ?? '',
                }),
            (entry.models ?? []).length
              ? t('sale.onlyModels', ' · 仅 {models}', { models: entry.models.join(', ') })
              : ''
          ].join('')),
        ),
        h('button', { style: css.btn(false), onClick: () => setInvite({ key: entry.prefix + '…', label: entry.label }) }, t('sale.actionInvite', '说明')),
        h('button', {
          style: css.btn(false),
          onClick: () => {
            void call({ op: 'saleStatement', id: entry.id }).then((r) => {
              if (r?.ok) return setStatement({ label: entry.label || t('sale.unnamed', '未命名'), text: r.statement })
              setNotice(r?.error || t('sale.errStatement', '取对账单失败'))
            })
          },
        }, t('sale.actionStatement', '对账单')),
        h('button', { style: css.btn(false), onClick: () => extend(entry, 30) }, t('sale.actionExtend30', '续 30 天')),
        entry.expiresAt ? h('button', { style: css.btn(false), onClick: () => extend(entry, 0) }, t('sale.actionForever', '永久')) : null,
        entry.quota == null ? null : h('button', { style: css.btn(false), onClick: () => resetQuota(entry) }, t('sale.actionReset', '归零')),
        h('button', { style: css.btn(false), onClick: () => topUp(entry, 100) }, '+100'),
        h('button', { style: css.btn(false), onClick: () => topUp(entry, -100) }, '−100'),
        h('button', { style: css.btn(false), onClick: () => rotate(entry) }, t('sale.actionRotate', '换一把')),
        h('button', { style: css.btn(false), onClick: () => flip(entry) }, entry.disabled ? t('sale.actionEnable', '启用') : t('sale.actionDisable', '停用')),
        h('button', { style: css.btn(false), onClick: () => drop(entry) }, t('sale.actionDelete', '删除')),
      )

      return h('div', null,
        h('div', { style: { ...css.mono, marginBottom: '12px' } },
          t('sale.intro', '打开后插件在 salePort 上监听，客户拿各自的密钥调用 /v1；密钥转发时被换成模型自己的密钥，客户永远看不到它。'),
        ),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' } },
          h('button', { style: css.btn(true), disabled: busy, onClick: toggle },
            busy
              ? t('sale.switching', '正在切换…')
              : sale?.enabled
                ? t('sale.stopSelling', '停止对外销售')
                : t('sale.startSelling', '开始对外销售'),
          ),
          h('span', { style: css.mono }, sale?.enabled
            ? t('sale.listening', '正在监听 :{port}', { port: sale.port })
            : t('sale.notListening', '没有监听')),
        ),
        notice ? h('div', { style: { color: 'var(--dsw-alias-label-error, #dc2626)', marginBottom: '10px' } }, String(notice)) : null,
        readyBlock,
        report ? h('div', { style: { ...css.mono, marginBottom: '4px' } }, reportText) : null,
        sale?.failures
          ? h('div', {
              style: { ...css.mono, marginBottom: '12px', opacity: sale.failures.total ? 1 : 0.65, color: sale.failures.total ? 'var(--dsw-alias-label-warning, #d97706)' : undefined },
            }, failText)
          : null,
        report?.top?.length
          ? h('div', { style: { ...css.mono, marginBottom: '12px' } },
              ...report.top.slice(0, 3).map((row) =>
                h('div', { key: row.keyId, style: { marginBottom: '2px' } },
                  t('sale.topRow', '{label} {spark} {credits} 积分', {
                    label: row.label || row.prefix,
                    spark: sparkline(row.days),
                    credits: Number(row.credits).toFixed(6),
                  }),
                ),
              ),
            )
          : null,
        h('div', { style: { marginBottom: '10px' } },
          h('button', { style: css.btn(false), disabled: !ledger.length, onClick: exportCsv }, t('sale.exportCsv', '导出流水 CSV')),
          h('button', { style: { ...css.btn(false), marginLeft: '8px' }, onClick: backupAll }, t('sale.backupAll', '备份全部数据')),
          h('button', { style: { ...css.btn(false), marginLeft: '8px' }, onClick: () => setRestoreOpen((open) => !open) }, restoreOpen
            ? t('sale.cancelImport', '取消导入')
            : t('sale.importBackup', '导入备份')),
        ),
        restoreOpen
          ? h('div', { style: { marginBottom: '12px' } },
              h('div', { style: { ...css.mono, marginBottom: '6px' } },
                t('sale.restoreHint', '把备份 JSON 贴进来（只恢复密钥、充值记录、价格与试用设置，模型不动）：')),
              h('textarea', {
                value: restoreText,
                onChange: (event) => setRestoreText(event.target.value),
                rows: 8,
                placeholder: '{ "object": "dsh-local-models-backup", ... }',
                style: { ...css.tierInput, width: '100%', fontFamily: 'monospace', fontSize: '12px' },
              }),
              h('button', { style: css.btn(true), disabled: busy || !restoreText.trim(), onClick: restoreBackup }, t('sale.importAction', '导入')),
            )
          : null,
        brief?.text
          ? h('div', { style: { ...css.row, alignItems: 'flex-start', marginBottom: '12px' } },
              h('pre', { style: { ...css.mono, flex: '1 1 auto', margin: 0, whiteSpace: 'pre-wrap', fontSize: '12px' } }, brief.text),
              h('button', { style: css.btn(false), onClick: () => copyText(brief.text) }, t('sale.copyBrief', '复制简报')),
            )
          : null,
        sale?.catalog?.length
          ? h('div', { style: { ...css.mono, marginBottom: '10px' } },
              t('sale.catalogTitle', '可售模型（/v1/models 返回同一份）：'),
              h('br'),
              sale.catalog.map((m) => m.id + (m.ready
                ? t('sale.modelReady', '（在跑）')
                : t('sale.modelStopped', '（已停止）'))).join('  ·  '),
            )
          : null,
        sale?.enabled
          ? h('div', { style: { ...css.mono, marginBottom: '14px' } },
              t('sale.addressesTitle', '给客户的地址：'),
              h('br'),
              (sale.urls ?? []).join('  '),
            )
          : null,
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '10px', alignItems: 'center' } },
          h('input', {
            value: publicUrl,
            placeholder: t('sale.publicPlaceholder', '对外地址，例如 https://api.example.com/v1（空=本机地址）'),
            onChange: (event) => setPublicUrl(event.target.value),
            style: { ...css.tierInput, flex: '1 1 auto' },
          }),
          h('button', { style: css.btn(false), disabled: busy || publicUrl === (sale?.publicUrl ?? '') , onClick: savePublicUrl }, t('sale.saveAddress', '保存地址')),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px', alignItems: 'center' } },
          h('input', {
            value: saleNote,
            placeholder: t('sale.notePlaceholder', '客户余额不足时看到的充值方式，例如 微信转账 30 元并备注密钥前缀'),
            onChange: (event) => setSaleNote(event.target.value),
            style: { ...css.tierInput, flex: '1 1 auto' },
          }),
          h('button', { style: css.btn(false), disabled: busy || saleNote === (sale?.topupNote ?? ''), onClick: saveSaleNote }, t('sale.saveNote', '保存说明')),
        ),
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          t('sale.defaultPrice', '默认价格：输入 {input} · 输出 {output} 积分 / 百万 token（1 元 = 10 积分）', {
            input: sale?.pricing?.input ?? 1.5, output: sale?.pricing?.output ?? 6,
          })),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px' } },
          h('input', {
            value: pricing.input,
            placeholder: String(sale?.pricing?.input ?? 1.5),
            onChange: (event) => setPricing((current) => ({ ...current, input: event.target.value })),
            style: { ...css.tierInput, width: '96px' },
          }),
          h('input', {
            value: pricing.output,
            placeholder: String(sale?.pricing?.output ?? 6),
            onChange: (event) => setPricing((current) => ({ ...current, output: event.target.value })),
            style: { ...css.tierInput, width: '96px' },
          }),
          h('button', {
            style: css.btn(false),
            disabled: busy || pricing.input === '' || pricing.output === '',
            onClick: savePricing,
          }, t('sale.savePrice', '改价')),
        ),
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          t('sale.autoStartLine', '按需启动：{state} · 客户请求一个停着的模型时自动加载（显卡被别的模型占着就返回 503 gpu_busy）', {
            state: sale?.autoStart ? t('sale.on', '开') : t('sale.off', '关'),
          }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px' } },
          h('button', { style: css.btn(false), disabled: busy, onClick: toggleAutoStart }, sale?.autoStart
            ? t('sale.autoStartOff', '关闭按需启动')
            : t('sale.autoStartOn', '开启按需启动')),
        ),
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          t('sale.swapLine', '空闲让位：{state} · 客户请求另一个模型时，正占着显卡的模型空闲满 {sec} 秒才会被换下', {
            state: sale?.swapIdleMs > 0 ? t('sale.on', '开') : t('sale.off', '关'),
            sec: Math.round(Number(sale?.swapIdleMs ?? 0) / 1000),
          }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px' } },
          h('input', {
            style: { ...css.tierInput, width: '90px' },
            placeholder: t('sale.swapPlaceholder', '秒，0=不换'),
            value: swapSec,
            onChange: (event) => setSwapSec(event.target.value),
          }),
          h('button', { style: css.btn(false), disabled: busy, onClick: saveSwap }, t('sale.saveSwap', '保存让位阈值')),
        ),
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          sale?.restart?.stopped?.id
            ? t('sale.restartGaveUp', '崩溃自动重启：已连续失败 {n} 次，停止重试（修好后手动启动一次即可清空）', {
              n: sale.restart.stopped.attempts ?? 0,
            })
            : sale?.restart?.last?.id
              ? t('sale.restartLine', '崩溃自动重启：{state} · 上次 {at} 第 {n} 次（延迟 {delay} ms）', {
                state: sale?.restart?.auto === false ? t('sale.off', '关') : t('sale.on', '开'),
                at: String(sale.restart.last.at ?? '').slice(11, 19),
                n: sale.restart.last.attempt ?? 1,
                delay: sale.restart.last.delay ?? 0,
              })
              : t('sale.restartLine', '崩溃自动重启：{state} · 上次 {at} 第 {n} 次（延迟 {delay} ms）', {
                state: sale?.restart?.auto === false ? t('sale.off', '关') : t('sale.on', '开'),
                at: '-',
                n: 0,
                delay: 0,
              }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px' } },
          h('button', { style: css.btn(false), disabled: busy, onClick: toggleAutoRestart }, sale?.restart?.auto === false
            ? t('sale.restartOn', '开启崩溃自动重启')
            : t('sale.restartOff', '关闭崩溃自动重启')),
        ),
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          t('sale.queueLine', '同时在途：{max}{live} · 满了给 503 queue_full，本机只有一张显卡时建议 1–2', {
            max: sale?.queue?.max || t('sale.unlimited', '不限'),
            live: sale?.queue?.max ? t('sale.queueLive', ' · 当前 {n}', { n: sale?.queue?.live ?? 0 }) : '',
          }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px', alignItems: 'center' } },
          h('input', {
            value: queueText,
            onChange: (event) => setQueueText(event.target.value),
            placeholder: t('sale.zeroUnlimited', '0 = 不限'),
            style: { ...css.tierInput, width: '100px', height: '32px' },
          }),
          h('button', { style: css.btn(false), disabled: busy, onClick: saveQueue }, t('sale.saveLimit', '保存上限')),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '10px', alignItems: 'center' } },
          h('button', { style: css.btn(true), disabled: smoking, onClick: runSmoke }, smoking
            ? t('sale.smoking', '自检中…')
            : t('sale.runSmoke', '自检一次')),
          h('span', { style: css.mono }, smoke
            ? (smoke.ok
                ? t('sale.smokeAllOk', '全部通过 · 扣了 {credits} 积分（临时密钥已删）', {
                    credits: Number(smoke.credits ?? 0).toFixed(6),
                  })
                : t('sale.smokeBad', '有一步没过，见下面'))
            : t('sale.smokeHint', '用临时密钥真实调用一次，检查端口/计费/流水')),
        ),
        smoke && smoke.steps
          ? h('div', { style: { ...css.mono, marginBottom: '10px' } },
              ...(smoke.steps ?? []).map((one, index) => h('div', { key: one.name + index }, (one.ok ? '✓ ' : '✗ ') + one.name + (one.detail ? ' · ' + one.detail : ''))),
            )
          : null,
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          t('sale.corsLine', '跨域：{value} · 浏览器直连时用，多个来源用逗号分隔，例如 https://app.example.com 或 *.example.com', {
            value: sale?.cors || t('sale.off', '关闭'),
          }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px', alignItems: 'center' } },
          h('input', {
            value: corsText,
            onChange: (event) => setCorsText(event.target.value),
            placeholder: t('sale.corsPlaceholder', 'https://app.example.com,*.example.com（空 = 不允许）'),
            style: { ...css.tierInput, width: '320px', height: '32px' },
          }),
          h('button', { style: css.btn(false), disabled: busy, onClick: saveCors }, t('sale.saveCors', '保存跨域')),
        ),
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          t('sale.trialLine', '试用：{state} · 已发 {issued} 把 · 每把送 {credits} 积分（日上限 {daily} · {rpm} 次/分）', {
            state: sale?.trial?.enabled ? t('sale.trialOpen', '开放') : t('sale.off', '关闭'),
            issued: sale?.trial?.issued ?? 0,
            credits: sale?.trial?.credits ?? 0.5,
            daily: sale?.trial?.dailyQuota ?? 0.1,
            rpm: sale?.trial?.rpm ?? 5,
          }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px', alignItems: 'center', flexWrap: 'wrap' } },
          h('button', { style: css.btn(false), disabled: busy, onClick: toggleTrial }, sale?.trial?.enabled
            ? t('sale.trialOff', '关闭试用')
            : t('sale.trialOn', '开放在线试用')),
          sale?.trial?.issued ? h('button', { style: css.btn(false), onClick: resetTrials }, t('sale.trialReset', '清空领取记录')) : null,
          h('span', { style: css.mono }, `curl -X POST ${String(sale?.publicUrl || (sale?.urls ?? [])[0] || '').replace(/\/v1$/, '')}/v1/trial -H 'content-type: application/json' -d '{"email":"you@example.com"}'`),
        ),
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          t('sale.buyLine', '自助购买：{state} · 待确认 {pending} · 已售 {paid} · 页面 {page}/buy', {
            state: sale?.buy?.enabled ? t('sale.trialOpen', '开放') : t('sale.off', '关闭'),
            pending: sale?.buy?.pending ?? 0,
            paid: sale?.buy?.paid ?? 0,
            page: String(sale?.publicUrl || (sale?.urls ?? [])[0] || '').replace(/\/v1$/, ''),
          }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' } },
          h('input', {
            value: buyNote,
            placeholder: t('sale.buyNotePlaceholder', '付款说明，例如 微信转账后把订单号发我'),
            onChange: (event) => setBuyNote(event.target.value),
            style: { ...css.tierInput, flex: '1 1 240px' },
          }),
          h('input', {
            value: plansText,
            placeholder: t('sale.plansPlaceholder', '套餐 积分:元，例如 10:1, 50:5'),
            onChange: (event) => setPlansText(event.target.value),
            style: { ...css.tierInput, width: '220px' },
          }),
          h('button', { style: css.btn(true), disabled: busy, onClick: () => saveBuy(true) }, sale?.buy?.enabled
            ? t('sale.savePlans', '保存套餐')
            : t('sale.openBuy', '开放自助购买')),
          sale?.buy?.enabled ? h('button', { style: css.btn(false), disabled: busy, onClick: () => saveBuy(false) }, t('sale.close', '关闭')) : null,
        ),
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          t('sale.notifyLine', '新订单通知：{state}{last}', {
            state: sale?.notify?.url ? sale.notify.url : t('sale.off', '关闭'),
            last: sale?.notify?.last
              ? ' · ' + t('sale.notifyLast', '上次 {at} {result}', {
                at: new Date(sale.notify.last.at).toLocaleTimeString(),
                result: sale.notify.last.ok ? '✓' : '✗ ' + (sale.notify.last.error || ''),
              })
              : '',
          }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px', alignItems: 'center', flexWrap: 'wrap' } },
          h('input', {
            value: notifyUrl,
            placeholder: t('sale.notifyPlaceholder', 'https://ntfy.sh/your-topic 或你自己的 webhook（空 = 关闭）'),
            onChange: (event) => setNotifyUrl(event.target.value),
            style: { ...css.tierInput, flex: '1 1 280px' },
          }),
          h('button', { style: css.btn(false), disabled: busy, onClick: () => setNotifyFormat(notifyFormat === 'json' ? 'text' : 'json') }, notifyFormat === 'json'
            ? t('sale.notifyFormatJson', '格式：JSON')
            : t('sale.notifyFormatText', '格式：纯文本')),
          h('button', { style: css.btn(false), disabled: busy, onClick: () => saveNotify(false) }, t('sale.saveNotify', '保存通知')),
          h('button', { style: css.btn(true), disabled: busy || !notifyUrl.trim(), onClick: () => saveNotify(true) }, t('sale.testNotify', '发一条测试')),
        ),
        h('div', { style: { ...css.mono, marginBottom: '6px' } },
          t('sale.digestLine', '每日简报：{state}{last}', {
            state: sale?.digest?.at ? sale.digest.at : t('sale.off', '关闭'),
            last: sale?.digest?.last
              ? ' · ' + t('sale.digestLast', '上次 {at} {result}', {
                at: new Date(sale.digest.last.at).toLocaleTimeString(),
                result: sale.digest.last.ok ? '✓' : '✗ ' + (sale.digest.last.error || ''),
              })
              : '',
          }),
        ),
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '14px', alignItems: 'center', flexWrap: 'wrap' } },
          h('input', {
            value: digestAt,
            placeholder: t('sale.digestPlaceholder', '每天几点发，例如 09:30（空 = 关闭）'),
            onChange: (event) => setDigestAt(event.target.value),
            style: { ...css.tierInput, width: '220px' },
          }),
          h('button', { style: css.btn(false), disabled: busy, onClick: () => saveDigest(false) }, t('sale.saveDigest', '保存时间')),
          h('button', { style: css.btn(false), disabled: busy, onClick: digestNow }, t('sale.digestNow', '现在发一份')),
        ),        orders.length
          ? h('div', { style: { marginBottom: '14px' } },
              h('div', { style: { ...css.mono, marginBottom: '4px' } }, t('sale.ordersTitle', '订单（新→旧）')),
              orders.slice(0, 6).map((one) =>
                h('div', { key: one.id, style: { display: 'flex', gap: '8px', alignItems: 'center', ...css.mono, marginBottom: '4px', flexWrap: 'wrap' } },
                  h('span', null, t('sale.orderRow', '{id} · {email} · {credits} 积分 / {yuan} 元 · {status}', {
                    id: one.id, email: one.emailHint, credits: one.credits, yuan: one.yuan,
                    // An expired order can still be paid later, so it keeps the
                    // confirm button: the seller is the one who sees the transfer.
                    status: t('sale.order.' + one.status, one.status)
                      + (one.status === 'pending' && one.hours ? ' · ' + t('sale.orderWait', '已等 {hours} 小时', { hours: one.hours }) : ''),
                  })),
                  one.status === 'pending' || one.status === 'expired' ? h('button', { style: css.btn(true), disabled: busy, onClick: () => confirmOrder(one.id) }, t('sale.confirmPayment', '确认收款')) : null,
                  one.status === 'pending' ? h('button', { style: css.btn(false), disabled: busy, onClick: () => cancelOrder(one.id) }, t('sale.actionCancel', '取消')) : null,
                ),
              ),
            )
          : null,
        h('div', { style: { display: 'flex', gap: '8px', marginBottom: '10px' } },
          h('input', {
            value: label,
            placeholder: t('sale.labelPlaceholder', '客户名，例如 老王'),
            onChange: (event) => setLabel(event.target.value),
            onKeyDown: (event) => { if (event.key === 'Enter') create() },
            style: { ...css.tierInput, flex: '1 1 auto' },
          }),
          h('input', {
            value: credits,
            placeholder: t('sale.creditsPlaceholder', '余额，空=不限'),
            onChange: (event) => setCredits(event.target.value),
            style: { ...css.tierInput, width: '120px' },
          }),
          h('input', {
            value: rpm,
            placeholder: t('sale.rpmPlaceholder', '次/分，空=不限'),
            onChange: (event) => setRpm(event.target.value),
            style: { ...css.tierInput, width: '120px' },
          }),
          h('input', {
            value: quota,
            placeholder: t('sale.quotaPlaceholder', '额度/周期，空=不限'),
            onChange: (event) => setQuota(event.target.value),
            style: { ...css.tierInput, width: '130px' },
          }),
          h('input', {
            value: daily,
            placeholder: t('sale.dailyPlaceholder', '日额度，空=不限'),
            onChange: (event) => setDaily(event.target.value),
            style: { ...css.tierInput, width: '120px' },
          }),
          h('input', {
            value: concurrent,
            placeholder: t('sale.concurrentPlaceholder', '并发，空=不限'),
            onChange: (event) => setConcurrent(event.target.value),
            style: { ...css.tierInput, width: '110px' },
          }),
          h('input', {
            value: expiryDays,
            placeholder: t('sale.expiryPlaceholder', '有效期（天），空=永久'),
            onChange: (event) => setExpiryDays(event.target.value),
            style: { ...css.tierInput, width: '150px' },
          }),
          h('input', {
            value: allow,
            placeholder: t('sale.allowPlaceholder', '可用模型，例如 local/*，空=全部'),
            onChange: (event) => setAllow(event.target.value),
            style: { ...css.tierInput, width: '200px' },
          }),
          h('button', { style: css.btn(false), disabled: busy, onClick: create }, t('sale.create', '新建密钥')),
        ),
        freshLine,
        fresh
          ? h('div', { style: { marginTop: '8px', marginBottom: '12px' } },
              h('div', { style: { ...css.mono, marginBottom: '6px' } }, '客户接入说明：'),
              h('textarea', {
                readOnly: true,
                value: inviteFor(fresh, label || '客户'),
                rows: 14,
                style: { ...css.tierInput, width: '100%', fontFamily: 'monospace', fontSize: '12px' },
              }),
              h('button', { style: css.btn(false), onClick: () => copyText(inviteFor(fresh, label || '客户')) }, '复制说明'),
            )
          : null,
        invite
          ? h('div', { style: { marginTop: '10px', marginBottom: '12px' } },
              h('div', { style: { ...css.mono, marginBottom: '6px' } }, `接入说明（${invite.label || '客户'}）：`),
              h('textarea', {
                readOnly: true,
                value: inviteFor(invite.key, invite.label),
                rows: 14,
                style: { ...css.tierInput, width: '100%', fontFamily: 'monospace', fontSize: '12px' },
              }),
              h('button', { style: css.btn(false), onClick: () => copyText(inviteFor(invite.key, invite.label)) }, '复制说明'),
              h('button', { style: { ...css.btn(false), marginLeft: '8px' }, onClick: () => setInvite(null) }, '关闭'),
            )
          : null,
        statement
          ? h('div', { style: { marginTop: '10px', marginBottom: '12px' } },
              h('div', { style: { ...css.mono, marginBottom: '6px' } }, `对账单（${statement.label}）：`),
              h('textarea', {
                readOnly: true,
                value: statement.text,
                rows: 16,
                style: { ...css.tierInput, width: '100%', fontFamily: 'monospace', fontSize: '12px' },
              }),
              h('button', { style: css.btn(false), onClick: () => copyText(statement.text) }, '复制对账单'),
              h('button', { style: { ...css.btn(false), marginLeft: '8px' }, onClick: () => setStatement(null) }, '关闭'),
            )
          : null,
        keys.length
          ? h('div', null,
              h('input', {
                value: topupNote,
                placeholder: t('sale.topupNote', '充值备注，例如 微信转账 30 元（下一笔充值会记上）'),
                onChange: (event) => setTopupNote(event.target.value),
                style: { ...css.tierInput, width: '100%', marginBottom: '8px' },
              }),
              keys.map(keyRow),
            )
          : h('div', { style: css.empty }, t('sale.noKeys', '还没有客户密钥。新建一把，把它发给对方就能按量调用。')),
        (sale?.topups ?? []).length
          ? h('div', { style: { marginTop: '14px' } },
              h('div', { style: { ...css.mono, marginBottom: '6px' } }, '收款记录（新→旧）'),
              ...(sale?.topups ?? []).map((item, index) => h('div', { key: (item.at ?? '') + index, style: css.row },
                h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
                  h('div', null, `${item.label || '未命名'} · ${Number(item.credits) > 0 ? '+' : ''}${Number(item.credits ?? 0).toFixed(6)} 积分`),
                  h('div', { style: css.mono }, [
                    String(item.at ?? '').replace('T', ' ').slice(0, 19),
                    item.note ? ' · ' + item.note : '',
                    item.balance == null ? '' : t('sale.balanceInline', ' · 余 {n}', { n: Number(item.balance).toFixed(6) }),
                  ].join('')),
                ),
              )),
            )
          : null,
        follow.length
          ? h('div', { style: { marginTop: '14px' } },
              h('div', { style: { ...css.mono, marginBottom: '6px' } }, `该联系谁（${follow.length}）`),
              ...follow.slice(0, 8).map((one) => h('div', { key: one.id, style: css.row },
                h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
                  h('div', null, `${one.label || '未命名'} · ${FOLLOW_LABELS[one.reason] ?? one.reason}`),
                  h('div', { style: css.mono }, one.text),
                ),
                h('button', { style: css.btn(false), onClick: () => copyText(one.text) }, one.kind === 'order' ? '复制催单' : '复制文案'),
                one.reason === 'expired' || one.reason === 'expiring'
                  ? h('button', { style: css.btn(false), onClick: () => extend(one, 30) }, '续 30 天')
                  : null,
                one.kind === 'order'
                  ? h('button', { style: css.btn(false), onClick: () => cancelOrder(one.id) }, '取消订单')
                  : null,
              )),
            )
          : null,
        traffic && traffic.series
          ? h('div', { style: { ...css.mono, marginTop: '10px' } }, [
              '最近 60 秒 · 峰值 ', String(traffic.peak ?? 0), ' 次/秒 · 在途 ', String(traffic.inflight ?? 0), ' ← ',
              sparkline((traffic.series ?? []).map((one) => one.calls)),
            ].join(''))
          : null,
        ledger.length
          ? h('div', { style: { marginTop: '14px' } },
              h('div', { style: { ...css.mono, marginBottom: '6px' } }, t('sale.recent', '最近调用（新→旧）')),
              ...ledger.map((item, index) => h('div', { key: (item.at ?? '') + index, style: css.row },
                h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
                  h('div', null, `${item.label || item.prefix || '未命名'} · ${item.model || '未指定模型'}`),
                  h('div', { style: css.mono }, [
                    String(item.at ?? '').slice(11, 19),
                    ` · ${item.promptTokens}→${item.completionTokens} tokens`,
                    item.stream ? ' · 流式' : '',
                    ' · 扣 ' + Number(item.credits ?? 0).toFixed(6),
                    item.balance == null ? t('sale.unmeteredInline', ' · 不计量') : t('sale.balanceInline', ' · 余 {n}', { n: Number(item.balance).toFixed(6) }),
                  ].join('')),
                ),
              )),
            )
          : null,
      )
    }

    /** The panel root. */
    function LocalModelsPanel() {
      const [tab, setTab] = React.useState('installed')
      return h('div', { style: css.page },
        h('div', { style: css.title }, t('panel.title', '本地模型')),
        h('div', { style: css.subtitle }, t('panel.subtitle', '管理本地模型：在市场里下载，或用「添加」选一个已有文件；也可以在「中转站」里接入云端接口。')),
        h('div', { style: css.tabs },
          h('button', {
            style: css.tab(tab === 'installed'),
            onClick: () => setTab('installed'),
          }, t('tab.installed', '已安装')),
          h('button', {
            style: css.tab(tab === 'market'),
            onClick: () => setTab('market'),
          }, t('tab.market', '市场')),
          h('button', {
            style: css.tab(tab === 'relay'),
            onClick: () => setTab('relay'),
          }, t('tab.relay', '中转站')),
          h('button', {
            style: css.tab(tab === 'sale'),
            onClick: () => setTab('sale'),
          }, t('tab.sale', '售卖')),
        ),
        h('div', { style: css.body },
          tab === 'relay'
            ? h(RelayTab)
            : tab === 'sale'
              ? h(SaleTab)
              : tab === 'installed'
                ? h(InstalledTab)
                : h(MarketTab),
        ),
      )
    }

    /** Sidebar icon: two stacked rows. */
    function ModelsIcon() {
      return h('svg', {
        width: 16, height: 16, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.5,
        'aria-hidden': true,
      },
        h('rect', { x: 2, y: 2, width: 12, height: 5, rx: 1 }),
        h('rect', { x: 2, y: 9, width: 12, height: 5, rx: 1 }),
      )
    }

    // ---- popover rows ------------------------------------------------

    /** Provider id for a model, matching what the Host registers. */
    const providerIdOf = (model) => `local-${model.id.replace(/_/g, '-')}`

    /** One popover row shaped like the host's own cells. */
    function MenuRow({ label, value, onClick, disabled, trailing }) {
      const content = [
        h('span', { key: 'l', style: css.menuCellLabel }, label),
        value !== undefined && value !== null
          ? h('span', { key: 'v', style: css.menuCellValue }, value)
          : h('span', { key: 'v', style: { flex: '1 1 auto' } }),
        trailing ?? h('span', { key: 'c', style: css.menuCellChevron }, '›'),
      ]
      if (!onClick) {
        return h('div', { style: { ...css.menuCell, cursor: 'default' } }, ...content)
      }
      return h('button', {
        type: 'button',
        role: 'menuitem',
        disabled,
        onClick,
        // Busy is expressed by the control itself, not by fading the row: a
        // grey row reads as "broken" and stays that way for as long as any
        // request is in flight.
        style: { ...css.menuCell, cursor: disabled ? 'default' : 'pointer' },
      }, ...content)
    }

    /**
     * Track-and-knob switch.
     *
     * The host ships no shared switch component, so each plugin draws its own;
     * this matches the one used by 启用智能体团队协作 so the row does not look
     * foreign next to it.
     */
    function Switch({ on, disabled, onToggle }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': on,
        disabled,
        onClick: (event) => {
          // The whole row is clickable too; stop the second toggle.
          event.stopPropagation()
          onToggle()
        },
        style: {
          position: 'relative',
          flex: 'none',
          width: '36px',
          height: '20px',
          borderRadius: '10px',
          border: 'none',
          padding: 0,
          cursor: disabled ? 'default' : 'pointer',
          background: on
            ? 'var(--dsw-alias-accent-fill, #3b82f6)'
            : 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.35))',
          transition: 'background 120ms ease',
        },
      }, h('span', {
        style: {
          position: 'absolute',
          top: '2px',
          left: '2px',
          width: '16px',
          height: '16px',
          borderRadius: '50%',
          background: '#fff',
          transform: on ? 'translateX(16px)' : 'translateX(0)',
          transition: 'transform 120ms ease',
          boxShadow: '0 1px 2px rgba(0,0,0,0.25)',
        },
      }))
    }

    /**
     * Rows for the local model that is currently selected.
     *
     * They live in `conversation.input.model.options`, which the host renders
     * directly under 推理等级 — the same slot other plugins use for
     * 启用智能体团队协作 and 上下文窗口, so these look native instead of bolted
     * onto the composer.
     *
     * Nothing renders unless the session is pointed at a model from this
     * plugin, which is what makes "start" unambiguous with several installed.
     */
    function LocalModelRows({ directory }) {
      const [models, setModels] = React.useState([])
      const [live, setLive] = React.useState([])
      const [pending, setPending] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      // True while a thinking toggle is reloading the model, so the 本地模型 row
      // can say so instead of showing a stale 运行中 for eight seconds.
      const [restarting, setRestarting] = React.useState(false)
      // The host's popover owns its own panes and does not hand out a drill
      // function, so this component keeps its own sub-view and swaps its rows.
      const [view, setView] = React.useState('root')
      // Custom-size draft for the sub-pane; kept here so it never leaks into the
      // sidebar's separate draft.
      const [paneCustom, setPaneCustom] = React.useState(false)
      const [paneK, setPaneK] = React.useState('')

      const snapshot = React.useSyncExternalStore(
        (onChange) => directory?.subscribe?.(onChange) ?? (() => {}),
        () => directory?.getSnapshot?.() ?? null,
      )

      // Optimistic echo of a switch the user just flipped.
      //
      // Without it the control renders the server's old value until the next
      // fetch lands, so it visibly snaps back and forth before settling. This
      // is cleared the moment fresh data arrives, never kept as truth.
      const [optimistic, setOptimistic] = React.useState(null)

      // One fetch routine, reachable both from the poll and right after an
      // action. Waiting for the next 5 s tick made every switch feel dead even
      // though the Host had already applied the change.
      const fetchState = React.useCallback((alive = true) => {
        return Promise.all([
          call({ op: 'list' }).then((r) => {
            if (alive && r.ok) setModels(r.models ?? [])
          }),
          call({ op: 'status' }).then((r) => {
            if (alive && r.ok) setLive(r.running ?? [])
          }),
        ])
      }, [])

      React.useEffect(() => {
        let alive = true
        fetchState(alive)
        const timer = setInterval(() => fetchState(alive), 5000)
        return () => { alive = false; clearInterval(timer) }
      }, [fetchState])

      const current = snapshot?.current ?? null
      const matched = current
        ? models.find((m) => providerIdOf(m) === current.provider) ?? null
        : null

      // Rewriting the provider config makes the model adapter rebuild, and for
      // a moment the session reports no selection at all. Rendering nothing
      // then makes the whole row group blink out and back on every toggle.
      // Remember the last live match and keep showing it through that gap.
      const lastMatch = React.useRef(null)
      if (matched) lastMatch.current = matched
      if (current && !matched) return null // genuinely switched to another model
      const model = matched ?? lastMatch.current
      if (!model) return null

      const running = live.some((entry) => entry.id === model.id)
      const busy = pending

      const act = (op, extra) => {
        if (busy) return
        setPending(true)
        setNotice(null)
        // Show the intended state immediately for switches whose value the
        // user is watching.
        if (op === 'setThinking') {
          setOptimistic({ id: model.id, thinking: !extra.disable })
          // The toggle reloads a running model, which takes several seconds.
          if (running) setRestarting(true)
        }
        void call({ op, id: model.id, ...extra }).then((r) => {
          setPending(false)
          setRestarting(false)
          if (!r.ok) {
            setNotice(r.error)
          } else if (r.needsRestart) {
            setNotice(t('notice.saved', '已保存，重启模型后生效'))
          } else {
            setNotice(null)
          }
          // Re-read immediately, then hand the display back to real data.
          void fetchState(true).then(() => setOptimistic(null))
        })
      }

      // A fresh optimistic value wins until real data replaces it.
      const thinkingOn = optimistic && optimistic.id === model.id
        ? optimistic.thinking
        : !model.launch?.disableThinking
      const tiers = model.launch?.tiers ?? []
      const activeContext = model.launch?.contextSize ?? model.contextSize ?? null

      // Context sub-view kept for the popover's own entry; the full tier list
      // also lives in the sidebar panel, next to the other launch parameters.
      if (view === 'context' && tiers.length) {
        return h('div', null,
          h('button', {
            type: 'button',
            onClick: () => setView('root'),
            style: css.menuBack,
          },
            h('span', { style: css.menuBackChevron }, '‹'),
            h('span', null, '上下文窗口'),
          ),
          ...tiers.map((tier) => h('button', {
            key: tier,
            type: 'button',
            disabled: busy,
            onClick: () => {
              act('setContext', { contextSize: tier })
              setView('root')
            },
            style: {
              ...css.menuOption,
              background: tier === activeContext
                ? 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.16))'
                : 'transparent',
            },
          },
            h('span', null, `${(tier / 1024).toFixed(0)}K`),
            tier === activeContext
              ? h('span', { style: css.menuCheck }, '✓')
              : null,
          )),

          // Free-form size, in K, for values the ladder misses.
          paneCustom
            ? h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 12px' } },
                h('input', {
                  type: 'number', min: '1', step: '1', value: paneK, autoFocus: true,
                  onChange: (event) => setPaneK(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key === 'Enter') {
                      const k = Number(paneK)
                      if (Number.isFinite(k) && k > 0) {
                        act('setContext', { contextSize: Math.max(512, Math.round(k * 1024)) })
                        setView('root')
                      }
                    }
                    if (event.key === 'Escape') setPaneCustom(false)
                  },
                  style: css.tierInput,
                }),
                h('span', { style: css.mono }, 'K'),
                h('button', {
                  type: 'button',
                  disabled: busy,
                  onClick: () => {
                    const k = Number(paneK)
                    if (!Number.isFinite(k) || k <= 0) return
                    act('setContext', { contextSize: Math.max(512, Math.round(k * 1024)) })
                    setView('root')
                  },
                  style: { ...css.menuOption, width: 'auto', padding: '0 8px' },
                }, '确定'),
              )
            : h('button', {
                type: 'button',
                disabled: busy,
                onClick: () => {
                  setPaneCustom(true)
                  setPaneK(String(Math.round((activeContext ?? 0) / 1024)))
                },
                style: { ...css.menuOption, border: 'none', borderTop: '1px solid var(--dsw-alias-border-secondary, rgba(128,128,128,.2))', borderRadius: 0 },
              },
                h('span', null, t('picker.custom', '自定义…')),
                h('span', { style: { ...css.mono } },
                  activeContext && !tiers.includes(activeContext)
                    ? `${Math.round(activeContext / 1024)}K`
                    : ''),
              ),
        )
      }

      return h('div', null,
        h(MenuRow, {
          label: '本地模型',
          value: restarting ? '重启中…' : running ? '运行中' : '未启动',
          disabled: busy,
          onClick: () => act(running ? 'stop' : 'start'),
          trailing: h(Switch, {
            on: restarting ? false : running,
            disabled: busy,
            onToggle: () => act(running ? 'stop' : 'start'),
          }),
        }),

        // Same shape as 本地模型. Turning it off also withdraws the host's
        // 推理等级 row, because the model then advertises no reasoning levels —
        // an effort means nothing while the server is told not to think.
        h(MenuRow, {
          label: '思考',
          value: thinkingOn ? '开启' : '关闭',
          disabled: busy,
          onClick: () => act('setThinking', { disable: thinkingOn }),
          trailing: h(Switch, {
            on: thinkingOn,
            disabled: busy,
            onToggle: () => act('setThinking', { disable: thinkingOn }),
          }),
        }),

        tiers.length
          ? h(MenuRow, {
              label: '上下文窗口',
              value: activeContext === null ? null : `${(activeContext / 1024).toFixed(0)}K`,
              disabled: busy,
              onClick: () => setView('context'),
            })
          : null,

        notice
          ? h('div', { style: css.menuNote }, notice)
          : null,
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        if (ctx.locale && typeof ctx.locale.register === 'function') {
          ctx.effect(() => ctx.locale.register(NS, DICTS), 'panel locale')
          const bound = ctx.locale.bind(NS)
          t = (key, fallback, params) => {
            const value = bound(key)
            const text = typeof value === 'string' && value !== key
              ? value
              : fallback === undefined ? key : fallback
            return fill(text, params)
          }
        }

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register({
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 5,
            label: t('panel.label', '本地模型'),
          }, ModelsIcon),
        )

        // `main` is a keyed slot; its key must match the panel id above.
        ctx.slots.inject('main', () =>
          ctx.slots.register({
            name: 'main',
            key: PANEL_ID,
          }, LocalModelsPanel),
        )

        // The model popover renders this slot directly under 推理等级, which is
        // where a context choice belongs — beside 启用智能体团队协作 and the other
        // option rows, not glued to the model name in the composer.
        ctx.inject(['slots', 'modelDirectories'], (scope) => {
          const directories = scope.modelDirectories
          scope.slots.inject('conversation.input.model.options', () =>
            scope.slots.register({
              name: 'conversation.input.model.options',
              id: 'local-models-rows',
              order: 40,
              inject: (sessionId) => ({
                directory: directories.directoryFor(sessionId).store,
              }),
            }, LocalModelRows),
          )
        })
      },
    }
  },
})
