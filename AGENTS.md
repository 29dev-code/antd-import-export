# AGENTS.md

给在本仓库工作的 AI Agent（以及人类协作者）的项目指南。**动手改代码前先读完本文件**；如果改完发现了新的坑或新约定，请顺手更新这里。

配套文档：
- `README.md` / `README_EN.md`：对外契约，改行为必须同步（中英两份）
- `RELEASING.md`：发布 SOP 与版本变更记录
- 本文件不进入 npm 包（`files` 未包含），只服务于仓库内的协作

---

## 1. 项目概览

`antd-import-export` 是一个基于 Ant Design 的 Excel 导入导出 React 组件库：一份 `FieldSchema[]` 驱动模板生成、逐格校验、分批提交、行级错误回填和导出。

- 技术栈：React 19（peer `>=18.2`）+ antd 6 + TypeScript strict + Vite 库模式 + Vitest
- Excel 读写：ExcelJS，**运行时动态 import**，不进主包
- 发布形态：ESM（`dist/index.mjs`）+ CJS（`dist/index.cjs`）+ 类型声明；入口只有 `src/index.ts`
- 目标用户：后台管理系统；导入/导出接口由使用方传入，库不绑定请求库
- **非目标（不要作为缺陷上报，也不要为此改代码）**：不支持 SSR / Next.js（作者确认，2026-11-27）。组件只保证浏览器端渲染；`useSyncExternalStore` 不提供 `getServerSnapshot`、构建产物不加 `"use client"` 是有意为之。若产品目标变化，先更新本文件再改代码。
- **非目标**：不提供 `FieldSchema` 运行期校验（`key`/`title` 唯一、属性范围、默认值合法性等由调用方负责；TS 类型已约束大部分）。文件侧的重复表头**会**被解析拒绝，见 §4.2。
- **使用前提**：组件必须在 antd `<App>` 内使用（`message`/`modal` 来自 `App.useApp()`，作者确认）。不提供 antd 静态方法兜底；缺少 `<App>` 时错误提示路径抛 TypeError 属使用方式错误，**不作为缺陷上报或修复**。
- **非目标**：导出侧不做 schema 校验：只按字段类型做展示转换（boolean/choice 转文案、date/time 归一化等），不检查值是否合法。`exportRows` 返回的行值必须符合字段契约（boolean 用 `true`/`false`、choice 用 `option_map` 内部值、text 用字符串、number 用合法十进制、date/time 用规范值等）；契约外值的行为不做保证（可能被 truthy/原样输出），**不作为缺陷上报或修复**，属调用方开发错误。
- **非目标**：分号分隔不做转义。`list` / `multiple_choice` 的值内不允许包含中英文分号（`;`/`；`，作者确认正常业务不会出现）；含分号会被当作分隔符拆成多项，属调用方数据问题，**不作为缺陷上报或修复**。
- **非目标**：导入单元格边界不处理（作者确认不重要）：纯时间单元格进 `date`/`datetime` 列会按 `1899-12-30` 导入、`Error`/`Boolean` 单元格当文本、Excel 1900 闰年与 date1904 序列号边界、`columnCount` 被格式残留撑大，均**不作为缺陷修复**。
- **非目标**：请求挂起不做超时/强制结束/弹窗逃生口（作者确认）：取消/暂停会一直等在途请求返回，必要时用户刷新页面；不新增 `requestTimeoutMs` / 强制取消等参数，避免增加复杂度。
- **非目标**：导入预览单元格不做键盘无障碍增强（作者确认）：展示态单元格只能鼠标点击进入编辑，不增加 `tabIndex` / `role` / 键盘触发；如未来有无障碍合规要求再单独立项。
- **非目标**：不做多语言 / i18n（作者确认）：UI 文案与校验文案固定中文，不提供 locale 参数或消息目录；未来有多语言需求时再单独立项（会涉及校验结果改为错误码/可注入消息、组件文案、文档与测试）。
- **非目标**：不提供全局任务清理 API（作者确认）：任务生命周期与持有它的组件实例绑定（`src/core/task/slot.ts`），换 id / 卸载即释放；业务方不需要、也不应该调用一个全局函数清空任务。`resetTasks` 仅内部测试使用，不从包根导出。

## 2. 常用命令

| 命令 | 用途 | 注意 |
| --- | --- | --- |
| `npm run verify` | **发布门槛**：lint + test + build + preview/test/consumer 类型检查（`typecheck:preview` + `typecheck:test` + `typecheck:consumers`） | 任何改动完成后必须全绿 |
| `npm test` | Vitest 全量用例 | node 环境，无 jsdom |
| `npm run lint` / `npm run lint:fix` | ESLint（0 warning 门槛，`no-explicit-any` 为 error） | |
| `npm run build` | Node 脚本跨平台清理 dist + vite build + tsc 生成 d.ts + 声明后处理 | 会重建 dist（已 gitignore）；最后一步 `scripts/fix-declarations.mjs` 给声明补扩展名并生成 `.d.cts`，不要跳过 |
| `npm run dev` | 监听构建（只出 js，不出 d.ts） | preview 类型检查可能读到旧 d.ts |
| `npm run preview` / `build:preview` | 构建后跑示例页 / 构建示例页 | 示例页引用 `dist`，不是 `src` |
| `npm run typecheck:preview` | 用发布出去的 d.ts 检查示例页 | 依赖先 build |
| `npm run typecheck:consumers` | 用 CJS/ESM/bundler 夹具检查发布声明的类型可用性 | 依赖先 build；已包含在 `verify` |
| `npm run typecheck:test` | 用 `tsconfig.test.json` 检查测试代码类型 | 已包含在 `verify` |
| `npx vitest run --dir src/__tests__` | 只跑正式用例（排除临时探针目录） | 推荐用这个而不是裸 `vitest run` |
| `npx prettier --check <file...>` | 只检查/格式化**你改的文件** | 仓库有历史格式漂移，verify 不检查格式；**禁止**对全仓库或 Markdown 跑 `--write` |

## 3. 目录与分层

```
src/core/dateTime.ts     日期/时间的唯一实现（解析/校验/补零/Excel Date/导出规范化）
src/core/schema/         字段类型、校验、默认值、多值分隔
src/core/excel/          ExcelJS 解析（parseSheet）、写出（worksheet）、运行时加载（runtime）、ImportRow
src/core/task/           任务状态机：importRunner / exportRunner / store / stats / slot（组件持有任务）
src/core/httpError.ts    HTTP 错误分类与文案
src/components/          ImportButton / ImportPreviewModal / ExportButton / ExportTaskModal ...
src/react/               useTaskDetail / useActiveTask / 防抖节流 hooks
preview/                 示例页（引用 dist，用于 demo 部署）
```

依赖方向：`components/react → core/task → core/excel → core/schema`；**core 不依赖 React**。不要反向引用。

## 4. 核心契约与不变量（改代码前必看）

### 4.1 日期时间：只允许一个实现

唯一实现是 `src/core/dateTime.ts`。`validate.ts` / `parseSheet.ts` / `worksheet.ts` 的字段日期时间解析、校验与导出规范化必须复用它；`exportFile.ts` 只复用 `pad2` 生成文件名时间戳（本地时间），文件名规则与字段值规则分开（历史上三处重复实现，其中一处漏补秒，导致合法 Excel 时间被误判格式错误）。

契约：
- `date`：严格 `YYYY-MM-DD`（4-2-2），且必须是真实日期（闰年/月末校验）；
- `time`：`H:mm` / `HH:mm` / `H:mm:ss` / `HH:mm:ss`，小时可 1 位，分秒必须 2 位；
- `datetime`：`YYYY-MM-DD` + 空白 + time；date 与 time 之间允许多个空白；
- 输出统一补零；**秒为 0 时不带秒**；
- 首尾空白会被忽略（parse/editor 两条路径一致）；
- ExcelJS 的日期单元格按 **UTC** 还原；导出侧 `Date` 也按 UTC；ISO-8601 字符串按**字面墙钟**取分量，不做时区换算；无法识别的值**原样输出**（非规范格式如 `2026/11/22`、`20261122`、dayjs 对象不再猜测转换）；
- 非法 `Date` 对象经 `String(value)` 回退为 `"Invalid Date"`（保留原值、不静默清空，属有意选择）；
- **不要为了日期格式化重新引入 dayjs**（已移除；原实现还会对消费方共享的 dayjs 实例执行 `extend`，是全局副作用）。

### 4.2 校验入口

- `validateField(value, fieldSchema)` 是唯一校验入口；单类型校验器是公开 API，其中 `validateDateField` / `validateTimeField` / `validateDateTimeField` 对**非字符串输入安全返回失败对象**（有测试覆盖）；其余校验器按 TS 签名接收 `string`，不要依赖它们处理其它类型。
- 导入链路统一走 `validateImportValues(values, fields, includedKeys, mode)`：`parse`（Excel 文本）/ `editor`（预览值）/ `payload`（接口值，失败抛错）。
- 空单元格 → `default_value`；`default_value` 为 `null`/`undefined` 或未配置才算没有默认值（`""`/`[]`/纯空白也是有效配置）：有默认值（含空默认值）按配置提交、`required` 不报错；没有默认值时 `required` → 「不能为空」、非必填 → payload `null`。
- 文件里没有的列不进入 `includedKeys` → 不提交（更新语义 = 不修改）。
- `importRows` 返回的错误体按 key 判定：**key 在本次导入的可导入字段中 → 字段错误**（在失败行「导入状态」的 Popover 中按字段展示）；**key 不在其中（含 `importable: false` 的导出专用字段）→ 整行错误**（直接展示错误文案，不显示英文 key）。返回的错误体不依赖 `detail` / `non_field_errors` 等后端约定，也不按后端错误文案做特殊归一化；但 `importRows` 直接抛异常时，`ImportButton.describeImportError` 会优先用异常响应体里的 `detail` 或首个错误文案作为暂停提示。
- 导入文件不支持合并单元格：`parseWorksheet` 入口检测到任意合并单元格会整份拒绝并提示范围（见 §9 ADR）；`readCellText` 对 `ValueType.Merge` 兜底返回空，避免 TypeError。
- 导入文件表头（列名）不允许重复：同一非空列名出现多列时整份拒绝并提示列字母（见 §9 ADR），否则会静默用后一列覆盖前一列；空表头列、以及命中 `importable: false` 的导出专用列不参与重复判断（识别依据是字段属性，不是表头 `(仅导出)` 文字）。
- choice 的 `option_map` 方向是「key = 接口内部值(唯一)，value = Excel/界面展示文案(也必须唯一)」（见 §9 ADR），不要写反；文案重复属于调用方配置错误，按对象属性顺序取第一个。
- 导入列先按 `FieldSchema.title` 匹配完整字段定义；命中 `importable: false` 的列整体忽略（不进 `includedKeys`、不算未知列/重复表头），表头里的「(仅导出)」只是导出提示文字，解析不依赖它。

### 4.3 ImportRow 是唯一数据源

`ImportRow.values` 保存编辑器值，`errors` 是字段错误；提交 payload 在真正导入时由 `buildImportPayload` 从 values 派生。不要在别处再维护一份 payload/values。

### 4.4 任务引擎不变量

- 暂停/取消**不中断已发出的接口请求**（`importRows`/`exportRows` 不接收 signal）；导入暂停/取消不 abort 内部 controller；导出取消会 abort 内部 controller，但只在分页阶段生效，进入生成文件阶段后取消请求会被忽略（任务最终完成），也不会中断已发出的 `exportRows`；
- 非行级错误（批次请求抛错，如网络/超时/5xx）时整批标记失败并**最终暂停**；公开 `ImportButton` 路径会把所有异常包装成 `ImportPauseError`（立即暂停），直接使用内部 runner 时非 `ImportPauseError` 异常先累计，超过阈值才暂停。库不做自动重试/确认弹窗，也无法保证服务端未写入，重复风险由接口幂等或人工核对承担（作者决策，见 §9 ADR）。
- 批次异常暂停时，任务级 `errorMessage` 带异常原因，并另弹一次 warning（内容为该 `errorMessage`；同一次暂停只提示一次，继续后再次异常会重新提示）；1.0.15 起导入弹窗正文/进度条不再重复展示任务级文案。普通行级失败仍只在失败行 Popover 展示原因。UI 是否弹窗看结构化 `pauseReason`，不解析 `errorMessage` 文案。
- 每轮 run 有 `runId`，旧 run 的 `finally` 用 runId 判断是否清理，避免误删新一轮的 runtime；
- 导入进度/行状态按 100ms 合批通知；任务终止/移除时把 taskId 从合批队列移除，全局 flush 定时器由内部 `resetTasks`（不对外导出）清理，否则到点自行结束；
- 导入 `batchSize` 默认 20、上限 200；导入内部并发固定 3（不对外暴露参数）；
- 导出游标必须**严格递增且不重叠**（`results` 页内按 `id` 严格升序；下一页 `firstId > cursor` 且 `lastId > cursor`），否则任务失败，防止死循环/重复导出；
- `exportRows` 契约固定为数字 `id` + `{ cursor_id }`；非数字/UUID/offset 分页由使用方 adapter 映射成数字游标，不泛化任意游标类型（见 README「后端适配」）。
- `onFinished` 只在终态（completed/failed/canceled）触发；暂停不是终态，但暂停中的任务被取消时触发；
- 任务终态后释放 runtime（暂停任务除外），Blob 留在任务上供弹窗下载；任务由 `dismissTask` 释放。
- store 发布的 `rowStates` / `failures` 必须是浅拷贝快照，不能直接暴露 runtime 内部数组（快照不可变）。

### 4.5 组件与 hooks

- `useTaskDetail` 用 `useSyncExternalStore` 订阅 store；**项目不支持 SSR，不提供 `getServerSnapshot`（非目标，见 §1）**；
- `useActiveTask` 是组件对任务的**唯一持有位**（实现见 `src/core/task/slot.ts`）：换 id、置空、组件卸载都会先 `dismissTask` 旧任务，因此不存在「失去引用」的任务；组件层不要绕过它去持有任务 id。**不提供 `resetTasks` 等全局清理 API**（非目标，见 §1）；
- `message/modal` 来自 `AntdApp.useApp()`；**使用方必须在 `<App>` 内使用组件（使用前提，见 §1）**，不做静态方法兜底；缺少 `<App>` 时错误提示路径会 TypeError，不算缺陷。
- 组件层不要直接改 store 内部结构，只用 `src/core/task` 暴露的操作函数。

### 4.6 公开 API

- `src/index.ts` 是唯一的 public surface。新增/删除/改签名 = API 变更，需要更新 README 并考虑 semver；
- **公开面已收口**：只导出 `ImportButton` / `ExportButton` / `exportRowsToFile` / `validateField` 与类型。单类型校验器、多值分隔、`importableFields`、`MAX_IMPORT_FILE_SIZE`、任务清理等能力留在 `core/` 内部，**不要随手从根导出**；确需新增导出时先问作者，并同步 README（中英）；
- 内部模块（`core/task/*` 等）不要随意从根导出；
- 公开 API 改动要同时评估 ESM/CJS 两种消费形态。

## 5. 防回归工作流（本仓库硬性要求）

背景：本仓库曾出现「修一个问题、带出另一个问题」的情况（日期格式化三处重复实现，其中一处漏补秒）。任何改动请按下面流程：

**改动前**
1. `git status` / `git diff`：确认工作区状态，不要把别人未提交的改动当成自己的；不覆盖未知改动。
2. 找到**所有调用方**：`grep -rn "被改函数\|被改文件" src preview`，逐个判断受影响行为。
3. 读相关测试，明确现有契约；对要改的行为做**基线快照**（临时 vitest 探针输出 JSON，放在 `.tmp-*` 目录，跑完删除），同时记录 `npm run verify` 基线。
4. 需要时用 `git archive HEAD src | tar -x -C .tmp-old` 留旧代码快照，做「旧 vs 新」行为对比。

**改动中**
5. 一次只改一个关注点/一个文件；每步立刻跑全量测试 + lint。
6. 与基线行为 diff：**只允许出现预期内的差异**；出现非预期差异先停下来修实现，**不要改测试迁就实现**。
7. 新增测试要能在旧实现上失败（证明它测的是真实行为）。

**改动后**
8. `npm run verify` 全绿。
9. 行为对比（旧 HEAD vs 当前）逐条列出差异，确认全部是预期变化。
10. 涉及时区/日期时，在 `TZ=Asia/Shanghai`、`TZ=America/New_York`、`TZ=UTC` 各跑一次测试。
11. 检查产物：`grep dayjs dist/index.*`、`exceljs` 仍是运行时 `import("exceljs")`、包体大小、`dist/index.d.ts` 公开导出是否意外变化。
12. 检查公开 API/类型声明（`src/index.ts` 是否改动、d.ts 是否变化）。
13. 清理所有 `.tmp-*` 临时目录；`git status` 应只包含预期文件。
14. 行为变化必须同步更新：README（中英两份）+ `RELEASING.md` 的版本变更记录（未发布改动先写在最上方的新条目，发布时补版本号）。**版本号只在发布前升一次**，不要随手改 `package.json.version`。
15. 改动较大时，安排一次**独立复审**（另一个 agent/人）：对比 HEAD 与当前行为矩阵、检查未预期变化、验证新测试有效性。

危险操作：
- ❌ 不要对整个仓库/Markdown/未改文件跑 `prettier --write`（会产生大量无关 diff；本仓库已有历史格式漂移，只格式化你改的文件）；
- ❌ 不要为了让测试通过而放宽/改写既有断言；
- ❌ 不要在无关改动里顺手修 §8 的已知问题（需单独立项，避免 scope 爆炸）；
- ❌ 不要在未被要求时 commit / push / 升版本 / 发布。

## 6. 测试约定

- 用例位置：`src/__tests__/*.test.ts`；node 环境，**没有 jsdom**，组件目前没有渲染测试（已知缺口）。
- 纯函数优先单测；Excel 相关用内存 workbook（参考 `parseSheet.test.ts`、`roundTrip.test.ts`、`worksheet.test.ts`）；导入任务用 `enqueueImport` + 订阅 store（参考 `importRunner.test.ts`）。
- 避免依赖真实定时器的顺序断言；新增用例尽量用 fake timers（`runtime.test.ts` 有示例）。
- 测试文件由 `tsconfig.test.json` 做类型检查（`npm run typecheck:test`，已包含在 `verify`）；不要因为“测试不参与构建”而忽略类型错误。
- 现有断言是契约：除非行为变化已被明确批准，否则不要改。

## 7. 代码风格与工程约束

- Prettier：`printWidth 128`、双引号、分号、`trailingComma: "es5"`；只检查/格式化你改动的文件。
- ESLint：`@typescript-eslint/no-explicit-any: error`，`react-hooks` 规则启用；不要用 `any`，必要时用 `unknown` + 收窄。
- 注释用中文，解释「为什么」而不是复述代码。
- `build` 用 Node 脚本跨平台清理 dist；CI 在 `.github/workflows/verify.yml`（push/PR 跑 `npm ci + npm run verify`）；`verify` 不包含格式检查；仓库仍无 coverage / 组件测试 —— 改动时靠人工纪律补足。
- 发布声明由 `scripts/fix-declarations.mjs` 后处理：`.d.ts` 相对导入补 `.js`（目录模块补 `/index.js`）、并生成对应 `.d.cts`（指向 `.cjs`）。改构建流程/声明输出时不要跳过它，`npm run typecheck:consumers` 会兜底检查 CJS/ESM/bundler 消费方。
- 提交信息沿用日期（如 `2026-11-27`），不强制 tag；详见 `RELEASING.md` §10。

## 8. 已知问题清单（不要顺手修，需单独立项）

以下来自一次完整审查，按影响排序。改动若与这些区域相关，先确认是否要一起处理，否则绕开、别引入新问题：

- **beforeImport**：已移除“返回 `ImportRow[]` 替换/过滤预览数据”的能力（见 §9 ADR）。现在它只是打开预览前的只读钩子，可用 `throw` 中止，返回值忽略；不要再引入基于返回值的重校验逻辑。
- **打包/工程化**：无 coverage、无组件测试（作者确认暂不补：需要 jsdom + `@testing-library` 等新依赖和配置，核心逻辑已有 166 条测试，组件靠类型检查+代码复审；未来组件长期维护时再单独立项）；`vite.config.preview.ts` 默认输出仓库内 `dist-preview`（部署时用 `PREVIEW_OUT_DIR` 覆盖）；CI/engines/跨平台 build 已补齐。

## 9. 架构决策记录（ADR）

### 2026-11-27：日期时间收敛到唯一实现，移除 dayjs

- 新增 `src/core/dateTime.ts`；`validate.ts` / `parseSheet.ts` / `worksheet.ts` 复用它做字段日期时间解析/校验/导出规范化，`exportFile.ts` 复用 `pad2` 生成文件名时间戳。
- 移除 `dayjs` 依赖（导入/校验/导出格式化由内部模块处理；文件名时间戳由 `exportFile` 生成）。
- 已接受的行为变化：
  1. 修复：Excel 原生时间/日期时间单元格的个位数秒补零（不再误判格式错误）；
  2. 导入放宽（只放宽、不收紧）：`datetime` 允许 1 位小时，日期时间首尾/内部多余空白被忽略，`date/time` 首尾空白被忽略，`date` 接受公元 1–99 年；
  3. 导出口径统一：`Date` 按 UTC、ISO-8601 按字面墙钟，非法字符串不再写 `Invalid Date`，无法识别的值原样输出；
  4. 依赖：移除 dayjs，构建产物中不再引用。
- 版本记录见 `RELEASING.md` 的 1.0.13 条目（该版本已发布）。

### 2026-11-27：合并单元格导入改为整份拒绝

- 问题：ExcelJS 把合并区域里非主单元格标成 `ValueType.Merge`，读其文本会拿到主单元格内容（重复解析出多行）；主单元格为空时读文本会抛 `TypeError`。
- 方案：`parseWorksheet` 在表头匹配前检测 `worksheet.hasMerges`，有任何合并即返回文件级提示（列出前 3 个范围，超过 3 个提示总处数），不再尝试解析；`readCellText` 对 `Merge` 值兜底返回空。
- 行为变化：含合并单元格的文件从「可能重复导入/崩溃」变为「明确拒绝并提示取消合并」；数据区之外的装饰性合并也会被拒绝（后续如需可放宽为只拒绝与表头/数据行相交的合并）。

### 2026-11-27：移除 beforeImport 返回 ImportRow[] 的能力

- 问题：返回数组会触发 `revalidateImportRows` 有损重算——解析阶段「不可读单元格」的错误（公式错误 / text 字段填了日期）无法从 `values` 反推，会被抹掉并填成 `default_value`；同时会丢弃 `includedKeys` 之外的 values。README 自己推荐的 `rows.filter(...)` 写法就会静默产出错误数据。
- 决策：该能力移除（按作者决策）。`beforeImport` 现在只在打开预览前触发，入参只读，可 `throw` 中止，返回值直接忽略；预览始终展示解析出的全部行。TS 下返回其它值会编译报错；JS 下返回非 `undefined` 时每次调用打印一次 `console.warn`。
- 代码：删除 `revalidateImportRows`；`ImportButton` 不再接收/处理返回值；`beforeImport` 类型改为 `(rows: readonly ImportRow[]) => void | Promise<void>`。

### 2026-11-27：number 校验防 OOM / 十进制词法 / 模板 number 文本格式

- 问题：`max_digits` 用 `toFixed(0)` 数整数位，指数输入（如 `1e999999999`）会按数值大小分配超大字符串导致 OOM；`Decimal` 还能解析 `0x10` / `0b101` / `0o17` / `1_000` 并把用户输入静默换成另一个数；导入模板的 number 列未设文本格式，长数字（订单号）在 Excel 录入时丢精度。
- 方案：
  - 整数位改用 `Decimal#e` 计算：`isZero ? 0 : max(0, abs().e + 1)`，不再分配字符串；
  - `Decimal` 构造前增加十进制词法白名单 `^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$`（保留指数写法）；
  - 模板调用 `applyTextColumnFormat(worksheet, fieldSchemas, true)`，number 列也按 `@` 文本格式。
- 行为变化：`0x`/二进制/八进制/下划线写法从「静默通过并转换」变为「不是有效数字」；模板 number 列变成文本格式；常规十进制与指数写法的校验结果、payload 不变。

### 2026-11-27：明确不支持 SSR / Next.js（非目标）

- 作者确认：项目不需要 Next.js / SSR，组件只用于浏览器端渲染。
- 因此 `useTaskDetail` 不加 `getServerSnapshot`、构建产物不加 `"use client"`，**后续审查不要再把“服务端渲染会抛错”当作缺陷**。
- 若未来要支持 SSR：需要 `getServerSnapshot`（返回 `undefined`）、构建 banner、SSR 渲染测试，并评估纯函数在 Server Component 中的使用方式；届时先更新本文件与 README。

### 2026-11-27：导入表头重复改为整份拒绝

- 问题：`matchHeaderColumns` 用 `Map<title, field>` 匹配，`validateImportValues` 按列顺序写入 `rowValues[key]`，同名列的后一列会覆盖前一列：第一列数据静默丢失；若后列为空，`required` 字段还会误报「不能为空」。`FieldSchema` 自身重复 `key`/`title` 同属配置错误，但按作者决策**不做运行期校验**（见 §1 非目标），只处理文件侧。
- 方案：`matchHeaderColumns` 统计每个非空表头的列字母（空表头、命中 `importable: false` 的导出专用列不参与；该 ADR 之后于 2026-11-28 改为按字段属性识别，不再依赖表头文字），出现多次即生成 `DuplicateHeader[]`；`parseWorksheet` 将其转为文件级 `headerMessages`（列出前 3 组列名+列字母，超过 3 组提示总组数）并提前返回 `rows: []`，与「缺少必填列」同时出现时一起返回。
- 行为变化：含重复表头的文件从「静默覆盖/误导报错」变为「整份拒绝并提示具体列」；正常文件、空表头文件行为不变。

### 2026-11-27：CJS 消费方类型可用（声明后处理 + 按条件 types）

- 问题：tsc 只产出一套 ESM `.d.ts`，CJS TypeScript 消费方报 TS1471/TS1479；声明相对导入无扩展名，严格 `node16/nodenext` + `skipLibCheck:false` 下报 TS2834。
- 方案：`npm run build` 最后一步运行 `scripts/fix-declarations.mjs`——`.d.ts` 相对导入补 `.js`（目录模块补 `/index.js`），并生成对应 `.d.cts`（specifier 指向 `.cjs`）；`package.json` 的 `exports` 按 `import`/`require` 分别指定 types；新增 `test/consumers` 夹具与 `npm run typecheck:consumers`（node16 CJS/ESM + bundler，`skipLibCheck:false`）并加入 `verify`。
- 行为：无运行时/API 变化；发布包新增声明副本（体积略增），外部 CJS/ESM 消费方类型检查已验证通过。

### 2026-11-27：导出游标契约定为 id 递增（升序）

- 问题：core 要求 id 倒序（下一页 `lastId >= cursor` 即失败），但示例页/常见后端按 id 升序分页，导致示例页导出超过 20 条时第二页必失败；README 也未明确方向。
- 决策：统一为 **id 递增（升序）**。`exportRunner` 校验：整页 id 必须是数字且严格递增、下一页最后一条 id 必须大于上一页 cursor、下一页第一条 id 也必须大于 cursor（防重叠重复导出）；README 中英明确排序与不重叠要求；导出测试覆盖成功路径、页内乱序、跨页回退、跨页重叠、缺 id、旧倒序拒绝。
- 行为变化（breaking）：按旧倒序约定实现的 `exportRows` 会在第二页失败，需要改为升序；示例页原本就是升序，无需改动。

### 2026-11-27：明确 `<App>` 为使用前提（非目标：静态兜底）

- 作者确认：组件一定在 antd `<App>` 内执行，`message`/`modal` 直接使用 `App.useApp()` 的 context。
- 因此不增加 antd 静态 `message`/`Modal` 兜底，也不把它当作缺陷；缺少 `<App>` 时错误提示路径的 TypeError 属接入方式错误。
- README 已有组件用法示例；后续如需强化接入提示，应先更新本文件（ADR）与 README，再改代码。

### 2026-11-27：导出侧不校验契约外值（非目标）

- 作者确认：正常前后端要求字段值一致，不在 schema 契约内的值属开发错误，库不负责兜底或运行期校验。
- 因此 `writeExportSheet` 保持“按字段类型展示转换”的职责：契约内值（boolean `true/false`、choice 内部值、text 字符串、number 合法十进制、date/time 规范值）导出→回读一致；契约外值（如 `"false"` 字符串、把 label 当内部值、text 传 Date、NaN/Infinity、非法日期）的行为不保证，也不作为缺陷。
- 实测契约内 9 类字段导出后重新加载解析全部一致；此前把契约外值当 P2 的结论撤销。

### 2026-11-27：option_map 方向反转为「内部值 → 展示文案」

- 决策（作者确认）：`option_map` 从「文案 → 内部值」反转为「内部值 → 展示文案」，即 **key 是接口内部值（唯一），value 是 Excel/界面文案**；更符合「key 是标识、value 是描述」的建模，也避免文案作为主键随 UI 改文案而变化。
- 代码：新增 `src/core/schema/optionMap.ts` 集中两个方向的查找；`validate.ts` / `worksheet.ts` / `defaultValue.ts` / `importEditor.ts` / `EditableImportCell` 同步；全部测试 schema 反转。
- breaking：使用方所有 `option_map` 需反转写法；Excel 展示文案与接口内部值的实际行为不变，见 RELEASING。
- 注意：反转后 key/value 都需要唯一（旧方向文案是 key 天然唯一；新方向文案变成 value，若重复会按对象属性顺序取第一个，属配置错误，不做运行期校验）。

### 2026-11-27：分号分隔不转义（非目标）

- 作者确认：正常业务数据不会出现分号，`list` / `multiple_choice` 不需要支持值内分号。
- 因此不引入反斜杠/引号转义：`joinMultiValues` / `splitMultiValues` 保持现状（公开 helper 语义不变）；值内含 `;`/`；` 会被拆成多项，属调用方数据问题，不作为缺陷。
- 若未来需要支持，先更新本文件与 RELEASING（涉及公开 helper 行为与旧文件兼容），再改实现。

### 2026-11-27：非行级错误自动暂停、人工继续重试（不做自动重试/确认弹窗）

- 作者确认：批次级异常（网络/超时/5xx 等非行级错误）整批标记失败并自动暂停即可，用户可手工点「继续导入」重试；不需要自动重试、确认弹窗或幂等键。
- 库无法判断服务端是否已写入，重试可能重复的风险由调用方接口幂等、或人工核对承担，不作为缺陷修复。
- 现有的行级提示（「该批结果未知，重试可能重复」）保留；任务级 `errorMessage` 在批次异常时由 warning 展示（1.0.15 起导入弹窗正文不再重复渲染），请求挂起属于 §1/§9 的非目标。

### 2026-11-27：导入单元格边界不处理（非目标）

- 作者确认：以下特殊单元格不重要，不修：
  1. 纯时间单元格进 `date`/`datetime` 列会静默导入成 `1899-12-30`；
  2. `Error` 单元格（如 `#N/A`）进 text 列会被当文本导入；`Boolean` 单元格同理；
  3. Excel 1900 闰年序列号（serial 1–60）与 date1904 数字序列号边界；
  4. `columnCount` 被格式残留撑大（仅影响性能）。
- 影响：特殊单元格可能产生静默错值；正常模板/正常填写不受影响。如未来要支持，先更新本文件并单独立项。

### 2026-11-28：默认值语义——配置即生效（含空默认值）

- 作者确认：`default_value` 只要不是 `null`/`undefined` 就按配置值提交；必填字段配置了默认值时不再报「不能为空」（包括 `""`/`[]`/纯空白）。
- 未配置默认值时维持原行为：必填报「不能为空」，非必填提交 `null`（清空）。
- 影响：`required` + 空默认值从报错变为通过（调用方需自行确认“必填可提交空值”的业务语义）；README 中英同步。

### 2026-11-28：请求挂起不增加超时/逃生口（非目标）

- 作者确认：取消/暂停后如果请求一直不返回，就保持等待；用户必要时刷新页面。不增加 `requestTimeoutMs`、强制结束按钮或运行中关闭弹窗等能力，避免参数和复杂度膨胀。
- 影响：接口彻底挂起时任务会停留在 running/canceling，弹窗无法关闭；这是已知限制，不作为缺陷修复。

### 2026-11-28：导入预览单元格不做键盘无障碍（非目标）

- 作者确认：预览表格的编辑入口保持鼠标点击，不增加 `tabIndex`、`role`、`Enter/Space` 触发与读屏标签；纯键盘用户无法进入编辑属于可接受限制。
- 若未来需要无障碍合规，先更新本文件并单独立项（涉及单元格焦点、虚拟表格滚动、读屏语义）。

### 2026-11-28：移除内部 concurrency 参数，固定并发 3

- 作者确认：`concurrency` 外部无法设置、内部也没有真实调用方，只被测试用来编排并发；直接删除该参数，`importRunner` 固定 `IMPORT_CONCURRENCY = 3`。
- 测试改为固定 3 个在途批次，用 pending Promise 控制启动与返回，断言使用排序/集合而非调用顺序；`NaN` 空跑问题随之消失。
- `ImportTaskOptions` 是内部类型（包根未导出），无公开 API 变化。

### 2026-11-28：不做多语言 / i18n（非目标）

- 作者确认：当前产品只面向中文后台，UI 文案、校验文案、任务提示保持中文，不增加 locale 参数/消息目录。
- 影响：约 115 处中文文案固定；未来要做多语言需将校验结果从字符串改为错误码或注入消息，属于独立的大改动，先更新本文件再立项。

### 2026-11-28：暂不引入组件测试 / coverage（非目标）

- 作者确认：当前不添加 jsdom、`@testing-library/react`、coverage provider；组件层继续靠 TypeScript、lint、`verify` 和代码复审兜底。
- 理由：组件测试从零搭建成本较高（依赖、环境、antd/虚拟表格 mock），而核心逻辑（解析、校验、任务引擎）已有完整单测；coverage 在缺少组件测试时收益有限。
- 若未来组件长期维护或多团队协作，先更新本文件，再单独立项补充。

### 2026-11-28：导入列按 FieldSchema 匹配，export-only 由 importable 判定

- 问题：`parseWorksheet` 之前只接收可导入字段，导出专用列匹配不到字段，只能靠表头里的 `(仅导出)` 文字忽略；合法列名包含该文字会被静默丢弃，未知列也能靠加文字绕过检查。
- 方案：`parseImportFile` / `parseWorksheet` 接收完整 `FieldSchema[]`；表头先按 `title` 匹配字段，命中 `importable: false` 的列整体忽略（不参与 `includedKeys`、未知列、重复表头判断）。`ImportButton` 用完整 schema 解析，模板/预览/提交仍只用可导入字段；导出表头的 `(仅导出)` 仅作为用户提示。
- 行为：包含 `(仅导出)` 但未匹配字段的列现在按「未识别列」报错，不再静默忽略；导出文件重新导入行为不变。

### 2026-11-28：暂停原因结构化 + 移除模板 key 后缀启发式

- 问题 1：导入弹窗用 `errorMessage.startsWith("导入异常：")` 判断是否弹窗，属于用文案猜状态；改文案或后端错误恰好以该前缀开头就会误判。方案：`TaskItem.pauseReason` 记录 `batch-exception` / `failures` / `validation` / `user-pause`，暂停时由 runner 设置、继续/取消时清空，弹窗只判断结构化原因。
- 问题 2：导入模板按 `field.key.endsWith("_name")` / `"_number"` 猜“外键名称/编号”并追加提示，`file_name`、`user_name` 等普通字段会被误提示。方案：删除该启发式，模板提示只来自字段类型、校验属性和默认值。
- 行为：模板不再自动生成外键提示；导入暂停/弹窗逻辑不变，但判断依据改为 `pauseReason`。

### 2026-11-28：导入错误体按可导入字段区分字段/整行错误

- 问题：`parseImportBatchResult` 之前把 `detail` / `non_field_errors` 当整行错误（DRF 约定），其他后端需要用这些键名；还按 DRF 错误文案做正则归一化，耦合具体后端。
- 方案：错误体的 key 在本次导入的可导入字段中 → 字段级错误；不在（含 `importable: false` 的导出专用字段）→ 整行错误（直接展示错误文案，不显示 key）。删除 DRF 文案归一化；`detail` 不再特殊处理。
- 行为：未知 key 从“按字段错误展示”变为“整行错误，直接展示错误文案”；`detail` 也只显示文案。任何后端在 `importRows` 中把响应转换成通用错误体即可。

## 10. 发布前检查清单（摘要，详见 RELEASING.md）

1. `npm run verify` 全绿；
2. `npm pack --dry-run` 确认包内容（`dist/index.mjs|cjs|d.ts|d.cts`、`README.md`、`README_EN.md`、`LICENSE`）；
3. README 中英同步；
4. 在 `RELEASING.md` 版本变更记录顶部新增/确认当前版本条目，并升 `package.json.version`（只在发布前升一次）；
5. 按 `RELEASING.md` 的发布/验证流程执行。
