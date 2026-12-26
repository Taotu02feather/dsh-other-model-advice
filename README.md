# dsh-other-model-advice

一个 DeepSeek Harness 插件：让你的主模型按需向单独配置的顾问模型要一份只读的第二意见（含结构化补丁建议）。主模型自己裁决要提供哪些片段，并在核对后负责落地修改与验证；插件负责显式调用、会话隔离、持久上下文、用量账本、额度提醒、缓存感知的请求重建，以及 DSH 插件页内的自带配置面板（星号遮罩填写 API Key、查看订阅额度状态卡片与增删/切换模型）。

要求 DeepSeek Harness `0.3.0-rc.5`、Node `>=24.22.3`。插件把主模型与顾问模型解耦，模型名称、允许清单、凭据引用和区域端点均由配置决定，不写死某个主模型或顾问模型。当前版本内置的默认适配器面向 MiniMax 订阅接口（Go/M Plan）；后续其他兼容协议可通过适配器扩展。插件只调用你配置的顾问接口及同一订阅的额度接口，当前内置适配器不提供普通按量 Key 回退，也不会自动升级、购买或切换套餐。

## 安装与凭据

可在 DSH 侧边栏 **插件（Plugins）→ 添加插件** 中直接填入仓库地址安装，或用 CLI 安装到指定 profile：

```sh
dsh plugin --profile <profile> add github:Taotu02feather/dsh-other-model-advice
```

仓库不提交 `node_modules`。如果从本地 clone 后以路径/link 方式安装，请先在插件目录准备依赖和构建：

```powershell
npm ci
npm run build
```

然后用 DSH 侧边栏的 **插件（Plugins）→ 添加插件** 填入该本地目录，或使用等价的本地路径/link 安装方式，完成后重启 DSH。只是原样运行已提交的 `dist`、不改源码时，执行 `npm ci --omit=dev` 即可；此后若要改 `src`，请再执行完整的 `npm ci`、`npm run build` 并重启。通过上面的 `github:` 方式安装时由 pnpm 处理依赖；仅修改文档不需要重新构建。

主模型与外部顾问的通用联动方法见 [主模型 × 外部顾问联动说明](docs/deepseek-flash-minimax-collaboration.md)：遇到困难问题主动询问外部顾问，每次调用前先查额度，额度充足时尽量多用，剩余不足 5% 时仍可用但缩小单次任务，并把核验后的顾问内容直接融入自己的输出。文中的 DeepSeek Flash 与 MiniMax 只是当前具体示例，不限制其他模型接入。

当前内置适配器的默认凭据引用名是 `MINIMAX_M_PLAN_API_KEY`（引用名可在高级设置里换）。安装启用后，打开 **侧边栏 → 插件 → 跨模型顾问** 即可在插件配置面板里：

- 通过带星号/圆点遮罩的密码框填写或清除 API Key（走 DSH 官方 `credentials` 服务**只写存入本机 `$DSH_HOME/.credentials.yaml`**，不写入 `cordis.patch.yml`，不回显明文，也不会进入 Git 仓库）；
- 在 API Key 区域下方、顾问模型选择上方查看 **订阅额度状态** 卡片：当前适配器展示订阅周额度与 5 小时窗口额度的进度条、已用百分比、状态、本地化重置时间及快照时间。右上角 **刷新** 会触发一次额度查询；保存或清除 API Key 后自动重新拉取。卡片会标明缓存快照、已刷新、过期快照、未配置凭据或请求失败，请求失败不影响下方配置表单；
- 增删 `allowedModels`、下拉切换默认顾问模型（模型清单由配置决定，新增模型可直接添加）、切换国内站/国际站与缓存/注入开关，保存后即时生效。

当 DSH 部署提供官方 `webServer` 时，Host 通过可选依赖注册精确路由 `GET /api/dsh-other-model-advice/quota`（`auth: 'required'` 并再次校验 owner principal，`Cache-Control: no-store`）；默认只读后台缓存，`?refresh=1` 才触发一次额度刷新。响应只包含白名单字段的脱敏 `snapshot`（周/5 小时用量、重置时间、状态、`source`、`stale`、`fetchedAt`、`error`）与 `advice`，绝不返回任何密钥或凭据明文。没有 `webServer` 时自动跳过；卸载或 HMR 时由 scoped effect 注销路由。

也可在启动环境或 `$DSH_HOME/.env` 中按当前凭据引用名设置 Key；插件只通过 DSH 凭据服务解析引用名，不落盘、不写进日志。**未配置时插件仍可加载，调用会返回可读的降级说明，不发起顾问调用。**

可选地通过 DSH profile 的插件配置覆盖以下字段（不必改 DSH 的其他 provider 条目）：

```yaml
- id: dsh-other-model-advice
  config:
    region: cn                 # cn（默认）或 global
    defaultModel: <model-id>   # 必须在 allowedModels 中；当前内置适配器的默认值见插件页
    allowedModels: [<model-id>]
    credentialRef: <CREDENTIAL_REF>
```

- `region` 选择默认国内站或国际站；也可用 `baseUrl` / `quotaUrl` 显式覆盖。`api` 当前只实现 `anthropic-messages`，`providerId` 当前仅支持内置适配器（默认 `minimax`）；其他 provider 需新增适配器。未知或不支持的协议会在加载时报配置错误。
- `modelMeta` 可为每个允许的模型标注 `contextWindow`、`reasoning`、`note`，并原样保留额外展示字段；不调用提供商校验模型是否存在。`advisor_models` 不访问网络。
- `defaultModel` 必须在 `allowedModels` 中；`advisor_default_model` 只持久化本地默认值覆盖，不改配置文件，也不要求模型是某个固定名字。
- `credentialRef` 只接受环境变量式引用名，不能是原始 Key。`refreshMs`（默认 60000）、`nearResetHours`（24）、`maxTurns`（40）、`maxContextChars`（12000）、`maxRefChars`（4000）、`compactionSummaryMaxChars`（800）、`maxArchivedContexts`（20）、`promptOrder`（900）可调。运行预算也可在插件页「高级设置」里直接调整：`defaultEffort`（默认 `high`）、`backgroundByDefault`（默认 `true`）、`maxOutputChars`（默认 4000），以及**前台调用**的 `requestTimeoutMs`（low 档兼旧配置，默认 30000 毫秒）、`mediumTimeoutMs`（90000）、`highTimeoutMs`（180000）、`maxTimeoutMs`（300000）。
- `injectCharter`、`injectQuota` 默认开启，分别注入章程与额度快照。`explicitCacheControl` 默认开启，仅在出站副本的最后一条 user 文本块加显式缓存标记；若配置的端点不接受该标记，可设为 `false`，仍会使用提供商自己的被动前缀缓存（若其支持）。
- `charterPath` 默认指向包内 `docs/advisor-charter.md`，按包根解析，不随工作目录变。源文件缺失或为空时使用内置的简短降级章程，不抛错。`ledgerPath` 显式设置时相对路径按 `DSH_HOME` 解析；固定数据路径永远不以当前工作区为基准。

## 给主模型的工具

- `advisor_ask`：`question`；可选 `model`、`mode`（解读/方案/推导/评审/补丁）、`effort`（low/medium/high/max，省略用 `defaultEffort`，初始为 high）、`maxOutputChars`、`context`、`context_excerpts`、`context_refs`、`run_in_background`。**默认后台执行**：当 DSH `jobs` 服务可用且 `backgroundByDefault=true` 时，调用立即返回 `{ kind: "background", jobId, status: "running", timeoutMs: null, ... }`，不阻塞前台；先继续其他工作。**后台任务不设客户端请求超时**，会一直运行到完成或 `job_kill`；完成后 DSH 自动向主模型发送通知，主模型空闲时会被唤醒（结果完整文本超过 DSH 内联阈值时，通知会提示用 `job_output` 取得完整结果；需要提前取可自行调用 `job_output`，取消用 `job_kill`）。`run_in_background:false` 强制前台并适用按 effort 分档的超时；没有 jobs 服务时省略该参数会退回前台。后台任务的结果是完整的 `AskResult` JSON。**上下文由主模型自主挑选**：`context_excerpts` 接入选定的主对话或代码片段，`context_refs` 指定可读的 `path` 或 `path:start-end`（相对主会话 cwd），两者合计受 `maxRefChars` 限制；引用经 DSH 文件服务读取并标注/截断，疑似凭据或私钥文件（含软链真实路径）会被拒绝。不要把密钥放进问题、摘录或引用。`mode: "补丁"` 仍保持顾问纯只读，同时从回答中解析结构化编辑/diff 块返回在 `suggestedEdits` 中，由主模型审阅后使用自身编辑工具落地并验证。返回回答、实际模型、上下文身份、`usage`（含 `cacheRead`/`cacheCreate`）、累计 `cacheHitRate`、`callId`、说明；正常调用还会追加账本。
- `advisor_models`：当前允许的模型、能力元数据、当前默认值、主会话最近实际使用的模型。
- `advisor_default_model`：修改持久化的默认模型覆盖，受 `allowedModels` 限制。
- `advisor_quota`：返回统一额度快照与建议。默认只读当前后台快照；`refresh: true` 才主动请求额度接口。无可信数据时是 unknown，不把未知当 0%；失败保留最后成功值并标 stale。
- `advisor_log`：用 `callId` 追加用途、是否采纳及短备注到账本（只追加，不改原行）。不要写密钥或大段内容。
- `advisor_context`：`status` / `list` / `compact` / `reset`。只显示元数据与计数，不倾倒整段历史；归档数量受 `maxArchivedContexts` 限制。

同一主 DSH 会话内，省略 `context` 或设为 `keep` 会续用当前逻辑上下文；`context: "new"` 归档旧上下文、创建新的逻辑上下文并交接最多 200 字符的摘要；其他名称是会话内独立的命名上下文。切换模型或 provider/接口时旧上下文归档、新建一代并交接短摘要，不把旧模型的历史伪装成同一前缀。不同主会话之间不共享上下文，默认模型覆盖则是本机全局的。

## 上下文、缓存与账本

- 所有上下文归属发起调用的主 DSH 会话，持久化在官方 `storageDomain`（domain `dsh_other_model_advice`）内：按逻辑上下文和代数保存元数据、不可变 turn、完整助手内容（含 `thinking`/签名）；失败或超时的 ask 不写入半轮。成功追问会把历史原样回放，并把缓存标记只加到临时请求副本，不污染已存储历史。
- 顾问的固定系统指令在首次创建上下文时快照并保存；模式、长度、effort、动态补丁与压缩摘要只进入 user 内容，不改变这个前缀。提供商返回的真实缓存读取/创建计数决定命中率，插件不虚构缓存命中。
- 不同 effort 的前台请求使用独立超时，并同步放宽 `advisor_ask` 的外层工具截止时间；后台任务使用任务自有的取消信号而不是前台超时，会一直运行到完成或取消。超时不会写入未完成上下文。所有同一主会话的顾问调用（含后台）仍按会话串行，因此后台续聊不会乱序写上下文；同一主题用 `context:"keep"` 可继续复用原来的 system 快照和历史以争取缓存命中。不要因为客户端超时就盲目重试：超时只说明客户端中止，可能仍有服务端消耗。
- 轮次或字符超过阈值时自动压缩：用同一上下文当前模型和同一系统快照，把较早前缀变成有上限的摘要检查点，保留最近的完整轮次；可手动 `compact`。系统快照虽不变，但压缩改写了历史后缀，旧后缀缓存会失效并需重新预热；不保证旧缓存读取。
- 账本只含元数据，默认 `$DSH_HOME/data/dsh-other-model-advice/ledger.jsonl`（目录和文件使用私有权限）。自动 ask 行含模型、上下文名、四项 token 计数、时间、`callId` 与当前用量百分比；压缩摘要另有 compaction 行；`advisor_log` 追加采用记录。问题和回答正文不写账本。

额度提醒按周额度已用比例（以及本地预算估算，若将来启用账单预算适配）分档：约 60–80% 谨慎，超过 80% 节约，超过 95% 且接近重置时优先落盘关键结论；周额度不结转。5 小时窗口只反映部分模型余量，不能据此断言所有模型受限。插件只给建议，不自动升级、购买、换模型或扣其他收费接口。

## 已知未在开发时验证

包内源码、类型检查和离线单元测试已覆盖请求构造、重试/失败、上下文与压缩、账本、凭据缺失、存储规则、额度路由的认证/刷新/脱敏/注销、额度卡片状态，以及后台任务句柄/完成结果/取消/不设超时、effort 分档前台超时和续聊。**真实顾问订阅凭据的联网调用、实际额度响应、后台任务实机与 `cacheRead`/`cacheCreate` 命中，需要配置凭据并重载插件后验证**；浏览器中的最终视觉仍需安装并重载插件后确认。`maxOutputChars` 是提示性软限制，不是硬截断保证。

许可证：MITNC-2.0 r2.2，见 `LICENSE` 与 `NOTICE`；该许可不向 Anthropic 授予权利，亦不允许 Claude 接触受约束材料。
