<p align="center">
  <h1 align="center">antd-import-export</h1>
  <p align="center">基于 Ant Design 的 Excel 导入导出套件，用一份字段定义驱动模板、校验、提交与导出。</p>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/antd-import-export"><img src="https://img.shields.io/npm/v/antd-import-export" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/antd-import-export"><img src="https://img.shields.io/npm/dm/antd-import-export" alt="npm downloads" /></a>
  <a href="https://github.com/29dev-code/antd-import-export/blob/master/LICENSE"><img src="https://img.shields.io/npm/l/antd-import-export" alt="license" /></a>
</p>

中文 | [English](./README_EN.md)

---

## 安装

```bash
npm i antd-import-export
```

React / react-dom / antd / @ant-design/icons 由宿主项目提供（版本见下方「依赖要求」）。

## 在线演示

[antd-import-export demo](https://demo.29dev.cn/antd-import-export/)

## 依赖要求

| 依赖              | 版本     |
| ----------------- | -------- |
| react             | >=18.2.0 |
| react-dom         | >=18.2.0 |
| antd              | >=6.3.0  |
| @ant-design/icons | >=5.0.0  |

组件内的 `message` / `modal` 使用 antd 的 `App` context，**请把组件放在 `<App>` 内使用**：

```tsx
import { App } from "antd";
import { ImportButton } from "antd-import-export";

<App>
  <ImportButton title="供应商" fieldSchemas={fieldSchemas} importRows={importSuppliers} />
</App>
```

## 字段定义

导入导出的一切都由 `FieldSchema[]` 驱动：导出用它生成表头，导入模板用它写填写要求，解析时用它逐格校验。**数组顺序就是列顺序。**

字段定义的 `key` 与 `title` 需由调用方保证唯一且规范（运行期不做字段定义校验）；`title` 会原样作为表头，首尾不要带空格或换行。

每个字段由公共部分和类型相关的 `property` 组成：

| 属性 | 必填 | 说明 |
| --- | --- | --- |
| `key` | 是 | 接口字段名；导出取数、提交 payload、行级错误回填都按它对应 |
| `title` | 是 | 列名：导出表头、模板里的填写说明、预览表格的列标题都用它 |
| `type` | 是 | 九种类型之一，决定 `property` 的结构和校验规则 |
| `property` | 是 | 类型相关配置，见下表 |
| `importable` | 否 | 默认 `true`。设为 `false` 表示该列**只导出不导入**：不进模板、不参与解析，导出表头会标注「(仅导出)」。重新导入时按 `title` 匹配字段定义，命中 `importable: false` 的列直接忽略；表头里的「(仅导出)」只是提示文字，解析不依赖它 |

```ts
import type { FieldSchema } from "antd-import-export";

const fieldSchemas: FieldSchema[] = [
  {
    key: "number",
    title: "编号",
    type: "text",
    property: { required: false, max_length: 20, default_value: null },
  },
  {
    key: "name",
    title: "名称",
    type: "text",
    property: { required: true, max_length: 60, default_value: null },
  },
];
```

| type | property | 说明 |
| --- | --- | --- |
| `text` | required / max_length / default_value | 按字符数校验长度 |
| `number` | required / precision / max_digits? / min_value? / max_value? / default_value | 精度按小数位数判断，不受浮点误差影响；只接受十进制写法（可带指数，如 `1e3`），不支持 `0x`/二进制/下划线；模板与导出的 number 列按文本格式写，长数字不会在 Excel 里丢精度 |
| `boolean` | required / true_label / false_label / default_value | 单元格填文案，接口值转成布尔 |
| `date` | required / default_value | 严格 `YYYY-MM-DD` |
| `time` | required / default_value | 接受 `H:mm` / `HH:mm`（可带 `:ss`），输出统一补零成 `HH:mm` 或 `HH:mm:ss`，秒为 0 时不带秒 |
| `datetime` | required / default_value | 日期部分严格 `YYYY-MM-DD`，时间部分同 `time`；秒为 0 时不带秒 |
| `list` | required / list_max_length / text_max_length / item_key? / default_value | 中英文分号分隔，导出统一用英文分号 |
| `single_choice` | required / option_map / default_value | 单元格填文案，接口值取 option_map 的 key |
| `multiple_choice` | required / option_map / default_value | 中英文分号分隔，导出统一用英文分号 |

`option_map` 的 **key 是接口内部值**（必须唯一），**value 是 Excel/界面展示文案**（**也必须唯一**，重复时按对象属性顺序取第一个）。例如 `{ ON_SALE: "在售", OFF_SALE: "停售" }`：Excel 里填「在售」，接口传 `"ON_SALE"`。（历史写法是反的：旧 `{ 在售: "ON_SALE" }` 升级时需反转为 `{ ON_SALE: "在售" }`，见 RELEASING。）

### 日期时间的输入与导出

- 导入时 `date` 严格 `YYYY-MM-DD`（4-2-2，且必须是真实日期）；`time` / `datetime` 的小时可以是 1 位，分秒必须是 2 位；日期与时间之间允许多个空白，首尾空白会被忽略。
- 输出统一补零：`9:05` → `09:05`，`2026-11-22 9:05` → `2026-11-22 09:05`；秒为 0 时不带秒（`09:05:00` → `09:05`）。
- 接口值与 `default_value` 请使用上述规范字符串。导出遇到 `Date` 按 UTC 解释、遇到 ISO-8601 字符串按字面墙钟取日期时间，不做时区换算；其他格式（如 `2026/11/22`、`20261122`、dayjs 等日期库对象）不再猜测转换，原样输出。

### default_value 的取值

`default_value` 使用字段的**接口值**（和提交给后端的 payload 同类型；number 额外接受 number），不是 Excel 里的展示文案：

| 字段类型 | default_value | 示例 |
| --- | --- | --- |
| text | string | `"无"` |
| number | number 或十进制字符串 | `0` / `"0"` |
| boolean | boolean | `false`（不是 `"否"`） |
| date / time / datetime | string | `"2026-01-01"` / `"09:00"` / `"2026-01-01 09:00"` |
| list | string[] | `["A", "B"]` |
| single_choice | option_map 的 key | `"ON_SALE"`（不是 `"在售"`） |
| multiple_choice | option_map 的 key 数组 | `["ONLINE"]` |

空单元格会填入默认值。`default_value` 为 `null` / `undefined`（或未配置）表示没有默认值：必填字段会报「不能为空」，非必填字段提交 `null`（清空该字段）。只要配置了默认值（包括空字符串 `""`、空数组 `[]`、纯空白字符串）就按配置值提交，必填字段也不再报错——如果必填字段配置空默认值，等于允许提交空值，请自行确认业务语义。模板展示时会自动把内部值转换成选项文案（例如 `ON_SALE` → `在售`）。

## 逐字段校验

```ts
import { validateField } from "antd-import-export";

const result = validateField("19.99", {
  key: "price",
  title: "价格",
  type: "number",
  property: { required: false, precision: 2 },
});

// { validateSuccess: true, validateValue: "19.99" }
```

## 组件

```tsx
import { ExportButton, ImportButton, exportRowsToFile } from "antd-import-export";

// 导入: 模板下载、文件解析、预览编辑、分批提交、行级错误回填
<ImportButton
  title="供应商"
  fieldSchemas={dataSchema}
  importRows={(rows) => supplierImportData(rows)}
  onModalClose={onRefresh}
/>

// 按当前筛选条件导出, 内部用游标分批拉取
<ExportButton
  title="供应商"
  fieldSchemas={dataSchema}
  exportRows={(params) => supplierExportData({ ...queryForm, ...params })}
/>

// 导出已在内存里的行(如勾选的行), 直接下载文件
await exportRowsToFile({ title: "供应商", fieldSchemas: dataSchema, rows: selectedRows });
```

任务状态和组件实例同生命周期：关闭弹窗或组件卸载时，对应的导入/导出任务（行状态、失败快照、导出文件）会被释放，不需要手动清理，也没有全局清理接口。

### ImportButton

| prop | 类型 | 说明 |
| --- | --- | --- |
| `title` | `string` | 模板文件名、任务标题、导入预览弹窗标题共用（按钮文案用 `buttonText`） |
| `fieldSchemas` | `FieldSchema[]` | 字段定义 |
| `buttonText` | `string` | 导入按钮文案，默认「导入」 |
| `batchSize` | `number` | 每批提交的行数，默认 20，上限 200（与后端约定）；小于 1 或非数字回落到 20，超过 200 按 200 |
| `importRows` | `(rows) => Promise<Record<string, unknown>[]>` | 一批行提交，返回等长结果；**空对象表示成功** |
| `beforeImport` | `(rows) => void \| Promise<void>` | 解析完成、打开预览前触发（行只读）；抛错即中止，返回值会被忽略 |
| `afterImport` | `() => void` | 任务结束（成功/失败/取消）时触发一次，通常用来刷新列表；暂停不触发 |
| `onModalClose` | `() => void` | 弹窗关闭后触发一次，任务结束（成功/失败/取消）或中途关闭都会触发 |

### ExportButton

| prop | 类型 | 说明 |
| --- | --- | --- |
| `title` | `string` | 文件名与任务标题 |
| `fieldSchemas` | `FieldSchema[]` | 字段定义 |
| `buttonText` | `string` | 按钮文案，默认「导出」 |
| `disabled` | `boolean` | 禁用导出按钮 |
| `exportRows` | `(params) => Promise<{ count, results }>` | 游标分页；**每行必须带数字 `id`，且 results 必须按 `id` 递增** |
| `beforeExport` | `() => void \| Promise<void>` | 创建任务前触发，可做二次确认或自定义校验；抛错即中止 |
| `afterExport` | `() => void` | 任务结束（成功/失败/取消）时触发一次 |
| `onModalClose` | `() => void` | 弹窗关闭后触发一次：任务结束（成功/失败/取消）关闭，或任务被外部清空时 |

### exportRowsToFile

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `title` | `string` | 用于生成 `标题_时间戳.xlsx` |
| `fieldSchemas` | `FieldSchema[]` | 字段定义 |
| `rows` | `object[]` | 已在内存中的行 |

### 导入数据约定

`importRows` 返回这一批每一行的处理结果，顺序与请求行一致：

| 返回 | 含义 |
| --- | --- |
| `{}` | 该行成功 |
| `{ "name": ["不能为空"] }` | 该行字段级失败，错误按字段展示在失败行「导入状态」的 Popover 中 |
| `{ "message": "名称已存在" }`（键不在字段定义里） | 该行整体失败，提示显示「名称已存在」 |
| `{ "warehouse": ["不存在"] }`（键不在字段定义里） | 同样按整体失败处理，提示显示「不存在」 |
| 返回条数与请求行数不一致 | 视为接口异常，任务暂停 |
| 抛出异常（含 HTTP 4xx/5xx、网络异常） | 暂停整个任务，可继续或取消 |

错误体的 key 是否在**本次导入的可导入字段**中决定错误类型：**key 在可导入字段里 → 字段级错误**，在失败行「导入状态」的 Popover 中按字段展示；**key 不在这里（含 `importable: false` 的导出专用字段）→ 整行错误**，直接展示错误文案（不显示 key）。返回的错误体不特殊处理 `detail` / `non_field_errors` 等具体后端约定，任何后端在 `importRows` 中转换成这个形状即可；如果 `importRows` 直接抛异常，库会优先用异常响应体里的 `detail` 或首个错误文案作为暂停提示。

导入文件不支持合并单元格：解析时检测到任意合并单元格会**整份拒绝**并提示范围（最多列出前 3 处及总处数），请先在 Excel 里取消合并后重新导入。

导入文件的表头（列名）不允许重复：同一列名出现多次会**整份拒绝**并提示具体列（如 `名称（A 列、C 列）`），无法判断该取哪一列。字段定义中 `importable: false` 的导出专用列（导出表头会标注「(仅导出)」）本身不参与解析，也不参与重复判断；识别依据是字段定义，不是表头文字。

单个导入文件大小上限为 **20MB**（公开常量 `MAX_IMPORT_FILE_SIZE`），超限文件会被直接拦截；库不限制导入行数，示例代码里的 20,000 条是使用方自己的业务校验。

### beforeImport 拿到什么

`beforeImport(rows)` 在**解析完成、打开预览之前**触发，`rows` 是解析并逐格校验过的行（只读），可用于校验/埋点。**不支持通过返回值替换或过滤预览数据**：返回值会被忽略，预览始终展示文件里的全部数据行。

```ts
import type { ImportRow } from "antd-import-export";

interface ImportRow {
  key: string; // 行唯一键(解析时按顺序生成)
  rowNumber: number; // Excel 里的真实行号, 便于用户对照
  values: Record<string, unknown>; // 编辑器值: 布尔/单选是文案, 多选是文案数组, 列表是分号拼接的字符串
  errors: Record<string, string>; // 字段级校验错误, key 是字段名
  taskIndex?: number; // 内部字段: beforeImport 里恒为 undefined, 不需要处理
}
```

| 行为 | 效果 |
| --- | --- |
| 不返回（`void` / `Promise<void>`） | 忽略返回值，继续进入预览 |
| 抛错 | 中止，预览不打开 |

> TypeScript 下返回其它值会编译报错（旧版「返回 `ImportRow[]`」的写法属于破坏性变更）；JS 调用方返回其它值时返回值会被忽略，并在每次调用时打印一次 `console.warn` 提示。

```tsx
// 中止：不合规就提示用户
beforeImport={(rows) => {
  if (rows.length > 20000) {
    throw new Error(`导入数据 ${rows.length.toLocaleString()} 条，超过上限 20,000 条，请分批导入`);
  }
}}
```

### 导出数据约定

`exportRows` 每次拉一批数据，返回：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `count` | `number` | 当前筛选条件下的总条数，用于进度显示 |
| `results` | `object[]` | 本页数据；**每行必须有数字 `id`**，且**同页内必须按 `id` 递增（升序）**，包用它做游标 |

分页规则由包驱动，`exportRows` 收到的参数只有两种：

| 调用 | `params` |
| --- | --- |
| 第一页 | `{}` |
| 后续页 | `{ cursor_id: 上一页最后一条的 id }` |

`results` 返回空数组即视为没有更多数据，任务结束；如果第一页就是空的，则任务失败并提示「没有可导出的数据」。

`results` 必须按 `id` **递增（升序）**返回；包会把本页最后一条 `id` 作为下一页的 `cursor_id`。相邻两页不能重叠（下一页第一条 `id` 必须大于上一页最后一条）；如果下一页的 `id` 没有严格变大（例如接口忽略了 cursor、重复返回同一页），任务会失败并提示检查 `cursor_id` 分页是否生效。

### 取消与暂停的时机

取消和暂停都**不会中断已经发出去的请求**，当前这一步跑完后才生效：

| 当前状态 | 点「取消」或「暂停」后的行为 |
| --- | --- |
| 导出的拉取过程中 | 取消：等当前数据返回后进入「已取消」 |
| 导出生成文件阶段 | 不支持取消（按钮已禁用），任务会正常完成 |
| 导入的提交过程中 | 取消：等在途批次返回后进入「已取消」；暂停：等在途批次返回后进入「已暂停」，若暂停时已无待导入行且没有失败/待修复行则直接完成 |
| 导入已暂停 | 取消立即生效 |

## 后端适配

库不绑定请求库或后端框架，只要求使用方在回调里转换成以下最小契约。

### `importRows`

- 入参：一批已校验行的 payload；
- 返回：与入参**等长**的数组，`{}` 表示该行成功；
- 错误体 key 在本次导入的可导入字段中 → 字段错误；不在 → 整行错误，展示错误文案。

```ts
// 任意后端响应 -> 通用错误体
importRows: async (rows) => {
  const result = await api.importRows(rows);
  return result.items.map((item) => (item.ok ? {} : { message: item.errorMessage }));
};
```

请求库抛错时直接 `throw`；库会暂停任务（能识别 HTTP 状态码时会给出对应文案）。

### `exportRows`

- 入参：第一页 `{}`，后续 `{ cursor_id: number }`；
- 返回：`{ count, results }`，`results` 每行必须有**数字 `id`**，并按 `id` 递增返回；
- 游标契约由库驱动：`cursor_id` 是上一页最后一条的 `id`，相邻页不能重叠。

其他分页方式需要适配。例如 offset 分页：

```ts
exportRows: async ({ cursor_id }) => {
  const offset = typeof cursor_id === "number" ? cursor_id : 0;
  const page = await api.list({ offset, limit: 20 });
  return {
    count: page.total,
    // 给每行补一个单调递增的数字 id 作为游标
    results: page.list.map((row, index) => ({ ...row, id: offset + index + 1 })),
  };
};
```

### 请求错误对象

请求库如果抛出的错误不是 `{ status, data }` / `{ response: { status, data } }` 形态，可以包装成该形态，库会给出更准确的错误文案；否则回退到 `error.message`。

## 公开 API

- 组件：`ImportButton`、`ExportButton`
- 函数：`exportRowsToFile`、`validateField`、单类型校验器（`validateTextField` / `validateNumberField` / `validateBooleanField` / `validateDateField` / `validateTimeField` / `validateDateTimeField` / `validateListField` / `validateSingleChoiceField` / `validateMultipleChoiceField`）
- 常量：`MAX_IMPORT_FILE_SIZE`、`MULTI_VALUE_SEPARATOR`
- 工具：`importableFields`、`joinMultiValues`、`splitMultiValues`
- 类型：`FieldSchema` 及各类型字段定义、`ImportRow`、`ImportRowResult`、`ImportRowErrorBody`、`ImportRowFieldError`、`PagedData`、`ExportRowsToFileOptions`、`ImportButtonProps`、`ExportButtonProps`、`ValidateResult`

## 本地开发

```bash
npm install
npm run dev              # 监听构建
npm run preview          # 构建后启动示例页
npm run verify           # 发布门槛: lint + 测试 + 构建 + 示例页/测试/消费方类型检查
```

## 许可证

MIT
