# 发布流程

本文记录 `antd-import-export` 从改完代码到 npm 上线的完整流程，以及每一步的判定标准。

## 0. 前置条件

| 项 | 要求 |
| --- | --- |
| Node / npm | Node `^22.12.0 \|\| >=24.0.0`（与 `package.json` 的 engines 一致）、npm 11+ |
| 账号 | 有 `czw96` 的发布权限 |
| 2FA | 账号开启了发布保护，`npm publish` 需要一次性验证码 |
| 仓库 | 已推送到 `github.com/29dev-code/antd-import-export`，否则 npm 页面上的仓库链接是空的 |

## 1. 发布前检查

```bash
npm run verify
```

一条命令跑六步，全部通过才能发布：

| 步骤 | 内容 |
| --- | --- |
| `lint` | ESLint，0 warning 门槛 |
| `test` | Vitest，纯函数与任务状态机用例 |
| `build` | 构建产物 + 类型声明 |
| `typecheck:preview` | 用**发布出去的 d.ts** 检查示例页，能同时发现类型定义和示例用法的问题 |
| `typecheck:test` | 用 `tsconfig.test.json` 检查测试代码 |
| `typecheck:consumers` | 用 CJS/ESM/bundler 夹具检查发布声明的类型可用性 |

`typecheck:preview` 依赖 `dist`，所以必须放在 `build` 之后。曾经因为示例页不参与类型检查，漏掉过一次 prop 名不匹配导致的白屏。

发布前建议再看一眼产物清单：

```bash
npm pack --dry-run
```

确认 `dist/index.mjs`、`dist/index.cjs`、`dist/index.d.ts`、`dist/index.d.cts`、`README.md`、`README_EN.md`、`LICENSE` 都在包里。

## 2. 定版本号

**当前仍在开发阶段**：确认包还没有真实使用者时，重命名或删除公开导出可以并入 patch / minor 一起发，不强制走 major。等出现真实使用者后，恢复严格 semver。

遵循 semver：

| 改动 | 版本 |
| --- | --- |
| 修 bug、改文案 | patch |
| 新增组件、新增 prop（向后兼容） | minor |
| 删除/重命名导出、改 `exports` 结构 | major |

本项目同时发 ESM 与 CJS。删除任一格式、移除 `exports` 里的子路径、或调整 `exports` 结构，都属于破坏性改动。

**版本号只在发布前升一次。** 本地多轮迭代不要每次都加号——没发出去的版本号不会出现在 npm 上，连着加几次会导致下次发布直接跳过好几号。发布前先对齐：

```bash
npm view antd-import-export version   # 当前线上版本
```

在它的基础上 +1 即可（未发布过的号可以复用）。

改 `package.json` 的 `version` 即可：

```bash
# 只改版本号，不产生 commit 和 tag
npm version patch --no-git-tag-version
```

不加 `--no-git-tag-version` 时 `npm version` 会自动 `git commit` + 打 tag，与本仓库「提交信息用日期」的约定冲突，通常不需要。

## 3. 发布

```bash
npm publish --auth-type=web
```

会打印一个 `npmjs.com/auth/cli/...` 的地址，浏览器里确认后命令自动继续，无需复制验证码。

另外两种方式：

```bash
npm publish                  # 终端里交互输入 6 位验证码
npm publish --otp=123456     # 直接带验证码，约 30 秒内有效
```

`publish` 会自动执行 `prepublishOnly: npm run build`，**不需要手动先构建**，但构建产物必须是本次代码的。

## 4. 发布后验证

```bash
npm view antd-import-export version
npm view antd-import-export maintainers
```

再从真实 registry 装一遍，确认产物完整：

```bash
mkdir -p /tmp/pack-check && cd /tmp/pack-check
npm init -y
npm i antd-import-export@<version>
ls node_modules/antd-import-export/dist/    # 应有 index.mjs、index.cjs、index.d.ts、index.d.cts
```

关键判据是产物完整且能正常加载，而不是「装上了」。在真实项目里构建一次，确认：

- 主 chunk 里没有静态引入 ExcelJS（首次导入时才动态加载）
- ESM 能正常 import
- 页面能正常渲染

## 5. 示例页部署

```bash
# 默认输出到仓库内 dist-preview
npm run build:preview

# 部署时覆盖输出目录
PREVIEW_OUT_DIR=/var/www/demo.29dev.cn/antd-import-export npm run build:preview
```

线上地址 `https://demo.29dev.cn/antd-import-export/`。示例页引用的是 `dist` 而不是 `src`，所以构建前会自动跑一次 `npm run build`。

## 6. 不发布时的本地联调

想在别的项目里试用，用 tarball，不要用 `npm link`：

```bash
# 本包
npm run build && npm pack --pack-destination /tmp

# 使用方项目
npm i /tmp/antd-import-export-<version>.tgz
```

`npm link` / `file:` 会把包变成符号链接，解析 `react` 时会命中本包 `node_modules` 里的开发依赖，出现两份 React，触发 "Invalid hook call"。tarball 装的是发布内容，不含 devDependencies。

改完代码后不必重新安装，直接覆盖产物：

```bash
rm -rf node_modules/antd-import-export/dist
cp -R /path/to/antd-import-export/dist node_modules/antd-import-export/dist
# 然后重启使用方的 dev server（Vite 默认不监听 node_modules）
```

## 7. 常见错误

| 报错 | 原因 | 处理 |
| --- | --- | --- |
| `EOTP` | 需要 2FA 验证码，且当前环境非交互 | 用 `--auth-type=web`，或在自己的终端里跑 |
| `E401` / `ENEEDAUTH` | 未登录或 token 过期 | `npm login` 后 `npm whoami` 确认 |
| `E403` 版本已存在 | 同一版本号不能重复发布 | 升 patch 后重发 |
| `E403` 无权限 | 账号没有该包的发布权限 | 确认登录的是 `czw96` |
| `prepublishOnly` 失败 | `prepublishOnly` 只跑 `npm run build`，构建挂了 | 先跑 `npm run verify` |
| `notarget a package version that doesn't exist` | 发布成功但本地 npm 元数据还是旧的 | 安装时加 `--prefer-online` |
| 发布后页面白屏 | 示例页/使用方类型没跟上 | 跑 `npm run typecheck:preview`，用无头浏览器渲染确认 |

## 8. 版本变更记录

只记对使用方有影响的改动；README 只面向最新版本，不放历史迁移说明。

### 未发布（版本号发布前再定）

- **breaking**：公开面收口为「2 组件 + 2 函数 + 类型」：只导出 `ImportButton` / `ExportButton` / `exportRowsToFile` / `validateField` 与类型；移除 9 个单类型校验器（`validateTextField` 等）、`importableFields`、`joinMultiValues` / `splitMultiValues`、`MULTI_VALUE_SEPARATOR`、`MAX_IMPORT_FILE_SIZE`。自定义界面用 `validateField` 保持同一套校验规则；多值仍按 README 的分号分隔约定处理
- **breaking**：移除包根导出 `resetTasks`。任务生命周期改为与持有它的组件实例绑定（`src/core/task/slot.ts`）：换 id、置空、组件卸载都会自动释放上一个任务，使用方删掉 `resetTasks()` 调用即可，导入/导出行为不变
- 修复：不再存在「失去引用」的孤儿任务（原先靠 `resetTasks` 兜底）；同时避免 `resetTasks` 中途清空导致的半重置（任务没了但预览行还在）
- 内部：`useActiveTask` 改用任务槽位；`ImportButton` / `ExportTaskModal` 不再自己 `dismissTask`，统一由槽位在换 id / 关闭时释放

### 1.0.17

- `antd` peer 最低版本从 `>=6.0.0` 提升到 `>=6.3.0`：两个任务弹窗改用 `mask={{ closable: false }}`（`mask.closable` 自 antd 6.3.0 提供），消除 antd 6.3+ 开发环境下 `maskClosable` 的弃用警告；仍使用 antd 6.0–6.2 的项目需先升级 antd

### 1.0.16

- 文档与注释清理：README（中英）、AGENTS、RELEASING 与实际代码对齐，修正过时/错误说明
- 内部变量命名整理（如 `getTaskSuccessCount` → `getTaskCompletedCount`），无运行时或公开 API 变化

### 1.0.15

- 修复：导入进度条下方不再重复显示任务级错误文案；错误信息仍保留在失败行、状态标签和批次异常弹窗中
- 修复：暂停/失败后编辑单元格不再清空后端返回的字段错误；旧错误保留到点击「继续导入」重新提交并拿到新结果

### 1.0.14

- 修复：导出任务弹窗的状态标签按状态使用语义色（失败红、完成绿、进行中蓝、暂停/取消橙），不再统一显示默认灰色
- 修复：点击「暂停」后「暂停中」至少可见 400ms 再切换为「继续导入」，避免在途批次瞬间返回时按钮闪烁；只影响展示，不延迟任务状态

### 1.0.13

- 修复：Excel 原生时间/日期时间单元格的个位数秒被误判为格式错误（`09:05:05` 不再解析成 `09:05:5`）
- 导入放宽：`datetime` 允许 1 位小时（`2026-11-22 9:05`），日期时间首尾及内部多余空白会被忽略；只放宽、不收紧
- 导出统一口径：`Date` 按 UTC、ISO-8601 按字面墙钟；非法字符串不再写成 `Invalid Date`，无法识别的值（如 `2026/11/22`、dayjs 对象、非法 `Date` 对象）按原值输出
- 移除 `dayjs` 依赖（导入、校验、导出格式化由内部模块处理；文件名时间戳由 `exportFile` 生成）
- 导入不再支持合并单元格：检测到任意合并单元格会整份拒绝并提示范围（最多列出前 3 处及总处数）；历史实现会重复解析同一行或抛 TypeError，数据区之外的装饰性合并现在也会被拒绝
- 导入时检测重复表头：同一列名出现多次会整份拒绝并提示具体列（历史实现会静默用后一列覆盖前一列，或对必填字段误报「不能为空」）
- CJS 消费方的 TypeScript 类型可用：新增 `.d.cts` 声明链与按 import/require 条件区分的 `types`（历史实现 CJS TS 项目报 TS1471/TS1479）；同时修复严格 `node16/nodenext` + `skipLibCheck:false` 下 `.d.ts` 相对导入缺扩展名的 TS2834
- 导出游标契约明确为 **id 递增（升序）**：`exportRows` 的 `results` 必须按 id 严格升序返回、相邻页不能重叠（下一页第一条 id 必须大于上一页最后一条），否则任务失败；历史实现要求 id 倒序，按旧约定实现的调用方需改为升序
- **breaking**：`option_map` 方向反转为「接口内部值 → Excel/界面展示文案」：key 是内部值（唯一），value 是展示文案；旧写法 `{ 在售: "ON_SALE" }` 需改写为 `{ ON_SALE: "在售" }`。校验/导出结果不变，但使用方 schema 必须同步反转（TS 类型无法提示方向）
- 默认值语义：`default_value` 只要不是 `null`/`undefined` 就视为已设置并按配置值提交（包括 `""`/`[]`/纯空白），必填字段配置默认值后不再报「不能为空」；未配置/`null`/`undefined` 时维持原行为（必填报错、非必填提交 `null`）。历史实现中必填字段配置空默认值会报「不能为空」
- 修复 `ExportButton` 在异步 `beforeExport` 期间双击、或等待期间组件卸载时创建孤儿导出任务的问题：增加 loading/防重入，任务活跃期间禁用按钮，异步等待结束后若已卸载则不再创建任务；并处理任务被外部清空（如 `resetTasks`）时弹窗兜底关闭，避免按钮被永久禁用
- 类型 API 增补：从包根导出 `ValidateResult`（`validateField` 等公开校验函数的返回类型），无运行时变化
- 内部：任务快照中的 `rowStates` / `failures` 改为浅拷贝，避免任务更新追溯修改已发布的旧快照
- 内部：导入预览的校验失败/无效行计数改为单次遍历 + `useMemo` 缓存，避免导入进度每 100ms 刷新时重复扫描 2 万行
- 导入列匹配改为按完整 `FieldSchema.title`：`importable: false` 的导出专用列由字段属性判定并忽略，不再依赖表头 `(仅导出)` 文字；表头仅包含该文字但未匹配字段的列现在会按未识别列报错（历史会静默忽略）
- 导入暂停原因改为结构化 `pauseReason`（batch-exception/failures/validation/user-pause），批次异常弹窗不再依赖 `errorMessage` 文案前缀
- 导入模板不再根据字段 `key` 后缀 `_name`/`_number` 猜测“外键名称/编号”提示（会误伤 `file_name` 等普通字段）；模板只保留类型、分号、默认值等字段属性说明
- 导入错误体改为按本次导入的可导入字段区分：key 在可导入字段中为字段错误，key 不在（含 `importable: false` 的导出专用字段）为整行错误（只展示错误文案，不显示英文 key）；删除 DRF 错误文案归一化与 `detail`/`non_field_errors` 特殊处理
- 导入任务暂停/失败时在预览弹窗展示任务级提示；批次异常自动暂停时任务级提示带上异常原因并弹窗提醒一次（历史只在失败行 Popover 里能看到异常原因，任务级提示未渲染）
- 移除 `beforeImport` 返回 `ImportRow[]` 的能力：返回值不再替换/重校验预览数据（预览始终展示解析出的全部行），需要中止请抛错；旧实现会静默丢失不可读单元格的错误并用默认值填充。**TypeScript 破坏性变更**：返回数组/其它值的旧 `beforeImport` 会编译报错，需删除返回值或改为抛错；JS 调用方返回值被忽略并在每次调用时打印一次 `console.warn`
- `number` 校验：整数位改用十进制指数计算，修复 `1e999999999` 这类指数输入触发 `toFixed` 超大分配导致页面 OOM；位数判断语义不变
- `number` 只接受十进制文本（可带指数，如 `1e3`），拒绝 `0x10` / `0b101` / `0o17` / `1_000` 等 Decimal 也能解析的写法（之前会静默转换成另一个数）
- 导入模板的 number 列改为文本格式（与导出一致），避免长数字（如订单号）在 Excel 录入时丢精度

### 1.0.5

| 1.0.4 及以前 | 1.0.5 |
| --- | --- |
| `ExcelImportButton` | `ImportButton` |
| `ExcelExportButton` | `ExportButton` |
| `BatchExportButton` | 移除组件，改用 `exportRows()` |

### 1.0.6

- 公开面收口：只保留 `ImportButton` / `ExportButton` / `exportRowsToFile`、Excel 读写与字段工具、`resetTasks`
- 回调命名：组件数据回调为 `importRows` / `exportRows`，完成回调改为 `afterImport` / `afterExport`，与 `beforeImport` / `beforeExport` 成对
- 新增 `maxRows`（导入导出与 `exportRowsToFile`，默认 2 万）与 `beforeImport` / `beforeExport` 前置回调
- 上限校验改为按接口返回的总数逐页校验，`totalCount` 只用于判断有无数据
- `datetime` 支持秒精度；导出弹窗去掉重复提示；组件拆分为 `task/` 六个模块

### 1.0.7

- 公开面移除 Excel 读写 API（`parseImportFile` / `buildExportBlob` / `exportExcel` / `downloadImportTemplate` / `buildImportPayload` / `autoAdjustColumnWidths`），由组件内部使用
- `ExportButton` 去掉 `totalCount`，空列表判断交给 `beforeExport`
- 两个组件新增 `buttonText`
- 导入接口返回的键若不在字段定义里，按整行失败处理
- 错误状态码识别扩展到 `error.status` / `error.statusCode`
- 导入接口抛出的异常统一暂停整个任务，不再把 422 整批行误标为失败

### 1.0.8

- 移除 `maxRows`，组件与引擎不再内置条数上限；改由页面在 `beforeExport` / `beforeImport` 里自行校验
- `beforeImport` 改为接收解析好的行 `(rows) => ...`，并在打开预览前触发，抛错则预览不打开
- 公开 `ImportRow` 类型
- 移除 `MAX_EXPORT_ROWS` / `MAX_IMPORT_ROWS` 常量与解析阶段的行数截断，条数上限完全由调用方决定

### 1.0.9

- 导入暂停不再触发 `afterImport`（暂停不是终态，用户可以继续），取消暂停中的任务时才触发
- 与文档一致：`afterImport` 只在成功 / 失败 / 取消时回调一次
- 两个组件新增 `onModalClose`，弹窗关闭时触发一次（完成、取消、中途关闭都算）
- `time` 字段支持 `HH:mm:ss`；解析时间单元格时不再错误地带上日期
- 移除 `importRows` / `exportRows` 的 `signal` 参数；取消和暂停统一为「当前请求返回后生效」
- 导入 `batchSize`：默认 20、上限 200，非法值回落默认；导出不设分批参数，只传游标，避免与后端接口耦合

### 1.0.10

- `ImportButton` 的 `afterImport` 改为可选：用 `onModalClose` 刷新列表时不必再传空函数

### 1.0.11

- `exportRowsToFile` 不再返回 Blob，调用即下载
- `beforeImport` 的 `rows` 改为只读 `readonly ImportRow[]`
- README 精简：删除幂等说明、合并示例、重写 beforeImport 与导入约定

### 1.0.12

- `beforeImport` 可以返回 `ImportRow[]`：用它替换预览数据，返回时自动重新校验并重排 `key`（该能力已在 1.0.13 移除）
- 返回空数组提示「没有可导入的数据」，不打开预览

## 9. 撤回版本

```bash
npm unpublish antd-import-export@1.0.0
```

72 小时内且没有其他包依赖时可以撤回；超过 72 小时或已有下载记录，通常只能发新版本修正。整个包名只能在 72 小时内、且无依赖时删除。**撤回会让依赖该版本的项目构建失败**，优先发新版本。

## 10. 提交与记录

本仓库的提交信息沿用其他组件包的习惯，用日期：

```bash
git add -A
git commit -m "2026-11-22"
git push
```

不强制打 tag，也不自动 npm 版本提交；npm 上的版本历史以 `npm view antd-import-export versions` 为准。
