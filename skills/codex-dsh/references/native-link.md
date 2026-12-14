# 原生会话连接

DSH 侧复用原生 Remote 协议的 Session 与 Agent Teams；Codex 侧复用原生 `queue`。客户端用 Node.js 22.22.3 或 24+ 的内置 WebSocket，不依赖 DSH 的 npm/Homebrew 安装，不需要 `--dsh-package`。不使用 `subagent_codex`：那个插件每次新建一次性 Codex，不保留本模式所需的用户主会话关系。

## 连接与权限

使用原生 `/connect?interactions=none` 换取 API Peer Cookie，并保持原生 WebSocket 的连接生命周期。只接受回环 HTTP(S) 地址，凭据不打印、不写进绑定文件、不传给模型。

默认读取原 Host 写入的 `$DSH_HOME/runtime/codex-dsh/desktop.url`；`DSH_HOME` 未设时使用 `~/.dsh`。可用 `--url-file` / `CODEX_DSH_URL_FILE` 指定一份只包含启动 URL 的私有文件，支持 UTF-8、UTF-8 BOM、PowerShell 5 默认的 UTF-16LE 和 CRLF。

仅明确知道一份本机日志包含真实启动地址时，才显式用 `--log` / `CODEX_DSH_LOG`；它取最后一条 `dsh web:` 地址，不能和 URL 文件同时指定。默认不读日志；脱敏日志不可用于连接。来源不符时直接失败，不改连其它安装。

DSH 未运行时，通过它实际安装的桌面入口启动。macOS 的 `open -a DSH` 只适用于确实名为 DSH 的自建 App，不是 Windows 或官方 Desktop 的通用命令。已有服务正在运行但鉴权或 API 报错时，检查当前入口和版本，不重启任务、不另启 Web 服务承接原会话、不改全局权限。默认会话沿用 DSH 已配置的模型。

连接使用 `interactions=none`，不会冒领 DSH 原生审批或自动回答人工问题。遇到 `input-required`，通过 DSH 界面查看实际提问或审批；如果用户的决定已明确且原生接口能表达，再按对应权限操作，不能把普通 prompt 当成审批结果。

## 在原 Host 发布连接文件

在**正在承载目标会话**的 DSH profile 的插件管理里，安装本 Skill 的 `assets/desktop-plugin/`（本地 bundle `codex-dsh-desktop`）。Web 从 Web profile 的插件管理安装；Desktop 使用当前 Desktop profile。先检查插件管理返回是否已应用，再用 `doctor` 检查；不要为安装启动另一个 Host。

连接插件只依赖两项 Host 能力：仅绑定 `127.0.0.1` 或 `::1` 的 WebServer，以及通过 `webserver/entry-url` 提供已签名地址的[官方 Token Provider](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/host/authentication-token/README.md)。已有 Provider 不动；仅有 Desktop 私有 IPC 鉴权时，由操作者在同一个 profile 显式装配匹配版本的官方 Token Provider。发布器不会自行添加、替换或重复挂载鉴权，也不读取 Desktop 私有 Cookie。

发布后，Codex 直接运行 `doctor`，或用 `--url-file` 显式指定文件，再按精确 Session ID 查询或 attach。导出 `DSH_HOME` 的位置必须与原 Host 一致。POSIX 发布目录/文件权限为 `0700`/`0600`；Windows 使用用户目录的 ACL。文件包含本机 owner 级连接权限，只分享文件路径，不把正文贴到消息、复制到日志、放入共享目录或提交 Git。

如果文件缺失，先看原 profile 是否已启用发布器以及是否只有一个官方 Token Provider；若出现 401，核对当前 Host 与它发布的文件，不改连其它实例。Host 异常退出可能留下过期文件，不要用它重新创建会话。发布器卸载只撤下发现文件，不影响现有浏览器登录或已建立的 API Peer。

bundle 的 `engines.dsh` 声明了可装配的 DSH 版本；不满足时使用匹配的官方版本，不放宽插件检查或替换 profile 的 Cordis。

## Windows 的 Codex 与 SDK

`Get-Command codex -All | Select-Object Source` 只用于定位。客户端只接收可执行二进制（Windows 为 codex.exe），以参数数组传递中文、多行、引号和 shell 符号，不经过 PowerShell/cmd 求值。PATH 里的 npm cmd 包装器不等于桌面配套 CLI。用 `--codex` 或 `CODEX_DSH_CODEX` 指定绝对路径；检查 queue 能力后将实际路径固化进绑定，不将 `exec resume` 当成替代。

Windows ESM 不接受裸盘符路径作为模块 URL。跨平台导入：

```js
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const file = path.join(os.homedir(), '.agents', 'skills', 'codex-dsh', 'scripts', 'sdk.mjs');
const sdk = await import(pathToFileURL(file).href);
```

### 验证范围

- macOS DSH `0.3.0-rc.1` Web profile：通过插件管理热装，读取原 Host 上的既有 Session，地址文件为 `0600`，未切换 Host。
- DSH `0.2.3-alpha.1` 官方组件隔离试验：Desktop 私有认证与 Token Provider 并存；卸载发布器不终止已有 API Peer，卸载 Token Provider 后才撤销该 Peer。
- Windows 真机 Desktop plugin 安装、原会话接入与 Codex queue 唤醒尚未验证；仓库的跨平台组件测试不替代真机安装。

## 命令

```sh
DSH_LINK="$HOME/.agents/skills/codex-dsh/scripts/dsh.mjs"
node "$DSH_LINK" help
node "$DSH_LINK" sessions --workspace /absolute/workspace
node "$DSH_LINK" status
node "$DSH_LINK" send --file /absolute/brief.md
node "$DSH_LINK" report --thread CODEX_UUID --session DSH_SESSION_ID --file /absolute/report.md
node "$DSH_LINK" read --after 123 --max-messages 30 --max-chars 24000
```

Codex 侧默认绑定当前 `CODEX_THREAD_ID`，创建绑定必须是实际 UUID。只有用户指定另一会话或做隔离验证时才覆盖它。DSH 的 `report` 必须显式传递首次派活提供的 `--thread` 和 `--session`，避免继承到别人的环境变量。来源 ID 检查用于防止投错，不是独立的身份认证系统。

绑定文件保存 Codex UUID 与配套 CLI 路径、DSH Session ID、真实工作区、无 token 的地址、读取游标和最近投递请求编号。它只保存双方关联，不保存模型历史、任务生命周期或消息副本。原生会话仍是上下文、执行和队列的 owner。

这是一对一的项目主控绑定。独立 [DSH 工具任务](agent-as-tool.md) 通过 `task/task-read/task-report` 使用另外的普通会话与回传票据，不覆盖绑定、不调用 `start/attach`，也不能借主控 `report` 冒充来源。

当前线程没有绑定时才 `start/attach`。已有绑定需要改接另一会话时，先确认原 DSH 主控是否仍在执行以及用户是否要求停止；不能仅因换绑取消旧任务。将确实要退出的绑定移入该状态目录的 `.trash/` 后再接入，不永久删除或覆盖。应用重启导致地址变化时，先用新地址的 `sessions` 核对同一 Session ID 与工作区，再只修改该绑定的无凭据 endpoint。

## 请求与结果边界

- 新建会话先以真实目录调用 `workspace/create({request:{path}})`，取得创建或复用的 `workspace.workspaceId`，再调用 `session/create({request:{workspaceId}})`。`cwd` 只指定执行目录，不建立项目归属；两字段不能同时传入。`createSessionInWorkspace` 为 `start` 和独立 `task` 共用此链路，项目失败时直接停止。
- 其它原生方法：`session/list`、`rename`、`projections`、`state`、`prompt`、`wait`，以及 `agentTeams/setEnabled`。
- `session/list` 当前返回全部摘要；`_request` 是该方法实际声明的参数名。其它 Session 方法使用 `request`。不根据相近名称自动尝试不同协议。
- `status` 组合主控状态、投影与直属子会话，不推进读取游标。子树、状态、任务板、历史与子 Agent 投递可从 SDK 独立使用，见 [协作 SDK](session-tools.md)。idle 仅表示当前未运行，不证明任务完成；不同查询的快照时间可能不同。
- `send` 默认使用 `mode: steer`，对应 DSH 的插话发送：输入进入 `next-step`，不必等整轮结束。明确留待下一轮才用 `send --mode queue`，输入进入 `next-turn`。插话不等于取消；要求停工时应使用原生 `session/cancel` 并核对作用范围，本脚本未暴露取消命令。
- 对已经排队的消息，先从原生 `session/state` 核对队列项 ID、来源 requestId 和内容，再调用 `session/updateQueue`，参数为 `{request:{sessionId,itemId,action:{kind:"steer"}}}`。它保留原消息身份并改为插话，不重新发送正文。仅在目标仍处于 queued 且 Agent 正在运行时可提升；若已被消费或当前不接受插话，如实返回状态，不重发。此操作由明确的用户意图触发，不批量提升其它排队消息。
- 脚本保留原生被动 `session.wait` 作为连接诊断工具，每次最长 55 秒；它观察 idle、人工输入或超时，不取消 Agent。它不是本模式的通信驱动，禁止以循环等待替代异步入站。
- `requestId` 是 DSH 原生去重身份。投递失败可能已被受理；绑定的 `lastRequest.accepted:false` 表示客户端未确认，不表示服务端一定没收到。检查状态，必要时用原 ID 和同一内容重发，不自动换 ID 重发。
- `wait/read` 使用 DSH 原生 seq 作为增量窗口，忽略思考和工具正文。截断会明确报告，游标不前进，完整资料仍在原 DSH 会话。

## 唤醒边界

`report` 不连接 DSH、不等模型回复，只读取已绑定的目标，执行：

```js
execFile(binding.codexExecutable, ['queue', '--thread', binding.codexThreadId, '--message', text]);
```

脚本使用参数数组调用 CLI，消息不经 shell 求值。返回 `queueAccepted` 只表示命令接受投递，不代表 Codex 已决策；超时或不确定错误不能盲目重发。此命令未提供本 Skill 可用的 requestId 去重参数，因此不额外声称恰好一次投递。DSH 需要反馈时由 Codex `send` 回同一原生 Session，普通汇报无需逐条确认。

保持持有线程的桌面 App 可用。已验证的行为是：Codex 一轮结束后，DSH 投递进入同一个线程并触发下一轮；没有另启 Agent 执行器。`queue` 沿用目标线程模型与设置，不能借它切换模型或推理档位。已关闭 App、远程主机、云端线程的消费行为未在本机验证，不据此承诺离线唤醒。

PATH 中的 Codex CLI 可能与桌面配套版本不同。`doctor` 与 `start/attach` 检查实际选用的二进制；其他安装位置通过 `--codex` 或 `CODEX_DSH_CODEX` 明确指定，创建时固化到绑定。CLI 或应用升级后，先核对 `queue --help` 和实际投递行为，不用另开 `exec resume`、改写会话数据库或绕过内部 App Tools 进程校验替代。

原生队列路线参考 [Wake Codex 的 QueueAdapter](https://github.com/rotcev/wake-codex/blob/main/scripts/wakecodex.py)。该项目为普通后台进程提供监听、回调与持久投递；DSH 本身能主动执行 `report`，本 Skill 不需要再运行那套监听服务。双向会话的参考还有 [Claude–Codex Bridge](https://github.com/KeeVeeG/claude-codex-bridge)，其 macOS/SSH 装配不作为本机依赖。
