# Security and migration

Quota 在本地保存账户设置和模型资料。`%APPDATA%\Quota\config.json` 记录账户与设置，`catalog_overrides.json` 保存用户编辑的模型资料，`hidden_models.json` 保存隐藏列表。这些文件不应包含 API Key、管理密钥、AccessKey 或控制台 Cookie；密钥由系统凭据管理器保存，键是服务名 `Quota` 加账户 id。

## 从 AgentPrice 升级

启动时，`storage.rs` 会针对新目录中缺失的三个 JSON 文件，逐个验证并从 `%APPDATA%\AgentPrice\` 复制。已存在的新文件不会被覆盖。旧文件保留；旧 JSON 无法解析时启动会报错，以免静默创建空配置并覆盖用户数据。

读取某账户凭据时，`secrets.rs` 先查 `Quota` 服务。如果没有条目，再读取旧 `AgentPrice` 服务并将原始凭据复制到新服务；旧条目保留。旧版裸 API Key 仍可读取。删除账户或清空某账户密钥会在新服务写入空条目，阻止旧凭据再次被回退逻辑读出。旧服务中的条目仍保留，供回滚使用；用户若要彻底清理，需自行确认旧版不再使用后删除。

Tauri identifier 仍是 `com.agentprice.desktop`（legacy compatibility），目的是维持旧安装的升级关系。不要在没有验证安装器升级和卸载行为前改动它。

## Rules

- 密钥只进入系统凭据管理器，不写入配置、日志、前端 bundle 或仓库。
- 自定义接口的请求头和请求体可能由用户填入敏感信息；当前配置格式会将它们写入 `config.json`。不要在这些字段放密钥，使用系统凭据字段。改进这一路径前，不应宣称所有自定义接口密钥都受凭据管理器保护。
- 价格页抓取和模型列表会访问对应的第三方站点；Quota 本身没有云同步或自有服务器。
- 充值、订阅和账单按钮只打开服务商页面，Quota 不处理支付。

## Defender

### Windows 上运行一段时间后被隔离

请在**发生隔离的设备**上查看「Windows 安全中心 → 病毒和威胁防护 → 保护历史记录」。先保留隔离状态，记录威胁名称、检测时间、操作、受影响文件名、Quota 版本及安装包来源。优先核对受影响的文件。记录里启动某项操作的进程有可能与被隔离的文件不同。只需共享这几项，遮住用户名和私有路径。微软说明[保护历史记录](https://support.microsoft.com/zh-cn/windows/security/windows-security/protection-history-in-the-windows-security-app)只保留两周。

也可使用 [check-defender.ps1](../scripts/check-defender.ps1) 读取本机 [Defender 事件](https://learn.microsoft.com/en-us/defender-endpoint/troubleshoot-microsoft-defender-antivirus)。在允许执行本地脚本的 PowerShell 中，从仓库根目录运行以下命令。若执行策略限制运行，直接查看安全中心即可。

```powershell
.\scripts\check-defender.ps1 -Days 14
```

脚本仅从 Windows Defender 的 Operational 日志筛选事件 1116 到 1119，匹配已知包名、Quota 目录或 quota.exe 进程。它把摘要显示在终端，省略完整路径、账户名、原始消息和命令行，不读取 Quota 配置、凭据或对话。它不上传文件，也不改防护设置。只分享与故障时间相符的条目。匹配数为零只表示在本机可用记录和匹配规则内没有找到条目。脚本读取失败会报告错误。

### 核对交付文件

1. 仅对仍在本机、来源可确认的文件核对 SHA-256 和 Authenticode。不要为取证恢复被隔离文件。将同版同类文件与可信的交付清单比较，分别核对安装包、安装后的程序及便携程序。若哈希不符，请暂停使用并检查来源。
2. 未签名、单机静态扫描结果和原生窗口短时测试都无法单独解释另一台电脑的运行期检测。结合受影响文件、威胁名称、检测时间和当时的操作核实。不要停用防护或设置排除项。
3. 若确认文件来自受控构建且有理由怀疑误报，由维护者确认可对外提交后，使用[微软文件分析入口](https://www.microsoft.com/en-us/wdsi/filesubmission)的 Software developer 选项申请复核。仅提交与检测相对应的可分发程序，排除个人配置、数据库和凭据。在收到复核结论前保留原始记录。

**English.** On the affected computer, open Windows Security → Virus & threat protection → Protection history. Keep the item quarantined. Record the threat name, affected filename, time, action, Quota version and download source. Hide private paths and usernames. The optional script above reads local events and prints a redacted summary. If scripts are restricted, use Windows Security. A local scan alone cannot resolve a detection on another device.
