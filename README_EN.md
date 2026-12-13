<p align="center">
  <h1 align="center">antd-import-export</h1>
  <p align="center">Schema-driven Excel import and export for Ant Design.</p>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/antd-import-export"><img src="https://img.shields.io/npm/v/antd-import-export" alt="npm version" /></a>
  <a href="https://github.com/29dev-code/antd-import-export/blob/master/LICENSE"><img src="https://img.shields.io/npm/l/antd-import-export" alt="license" /></a>
</p>

[中文](./README.md) | English

---

[Live demo](https://demo.29dev.cn/antd-import-export/)

## Requirements

| Package           | Version  |
| ----------------- | -------- |
| react             | >=18.2.0 |
| react-dom         | >=18.2.0 |
| antd              | >=6.3.0  |
| @ant-design/icons | >=5.0.0  |

## Installation

```bash
npm i antd-import-export
```

React / react-dom / antd / @ant-design/icons are provided by the host app (versions above).

`message` / `modal` inside the components use antd's `App` context, so **wrap them in `<App>`**:

```tsx
import { App } from "antd";
import { ImportButton } from "antd-import-export";

<App>
  <ImportButton title="Supplier" fieldSchemas={fieldSchemas} importRows={importSuppliers} />
</App>
```

## Field schema

Everything is driven by `FieldSchema[]`: export headers, template hints and cell-level validation. **The array order is the column order.**

Field `key`s and `title`s must be unique and clean (field definitions are not validated at runtime); `title` is used verbatim as the Excel header, so avoid leading/trailing spaces or newlines.

Each field is the common part plus a type-specific `property`:

| Field | Required | Notes |
| --- | --- | --- |
| `key` | yes | API field name; used for export data, the submit payload and mapping row errors back |
| `title` | yes | Column name: export header, template hint and preview column all use it |
| `type` | yes | One of nine types; decides the shape of `property` and the validation rules |
| `property` | yes | Type-specific config, see the table below |
| `importable` | no | Defaults to `true`. `false` means **export only**: excluded from the template and parsing, and the export header is marked "(仅导出)". On re-import, columns are matched by `title` against the field definitions, and columns whose field has `importable: false` are ignored; the marker text is only a hint and is not used for matching |

```ts
import type { FieldSchema } from "antd-import-export";

const fieldSchemas: FieldSchema[] = [
  {
    key: "name",
    title: "Name",
    type: "text",
    property: { required: true, max_length: 60, default_value: null },
  },
];
```

| type | property | notes |
| --- | --- | --- |
| `text` | required / max_length / default_value | length checked in characters |
| `number` | required / precision / max_digits? / min_value? / max_value? / default_value | precision judged on decimal places; only decimal literals are accepted (exponent notation like `1e3` is allowed, `0x`/binary/underscores are not); template and export columns use text format so long numbers keep full precision in Excel |
| `boolean` | required / true_label / false_label / default_value | labels in the cell, boolean on the wire |
| `date` | required / default_value | strict `YYYY-MM-DD` |
| `time` | required / default_value | accepts `H:mm` / `HH:mm` (optionally `:ss`); output is zero-padded to `HH:mm` or `HH:mm:ss`; seconds are dropped when zero |
| `datetime` | required / default_value | date part is strict `YYYY-MM-DD`, time part follows `time`; seconds are dropped when zero |
| `list` | required / list_max_length / text_max_length / item_key? / default_value | Chinese or English semicolons; exports always use `;` |
| `single_choice` | required / option_map / default_value | label in the cell, `option_map` key on the wire |
| `multiple_choice` | required / option_map / default_value | Chinese or English semicolons; exports always use `;` |

`option_map` maps **API value → display label**: the **key is the internal API value** (must be unique), while the **value is the label** shown in Excel/UI (**and labels must be unique too**; duplicates resolve to the first one by object property order). For example `{ "ON_SALE": "On sale", "OFF_SALE": "Off sale" }`: the Excel cell contains `On sale` and the API receives `"ON_SALE"`. (Older versions used the opposite direction: `{ "On sale": "ON_SALE" }` must become `{ "ON_SALE": "On sale" }` when upgrading, see RELEASING.)

### Date and time input/export

- Import: `date` is strict `YYYY-MM-DD` (4-2-2 and a real calendar date); `time` / `datetime` accept a 1-digit hour, minutes/seconds must have 2 digits; multiple spaces between date and time are allowed, and surrounding whitespace is ignored.
- Output is zero-padded: `9:05` → `09:05`, `2026-11-22 9:05` → `2026-11-22 09:05`; seconds are dropped when zero (`09:05:00` → `09:05`).
- Use these canonical strings for interface values and `default_value`. On export a `Date` is read as UTC and an ISO-8601 string by its literal wall clock, with no timezone conversion; other formats (e.g. `2026/11/22`, `20261122`, dayjs-like objects) are no longer guessed and are written as-is.

### `default_value`

`default_value` uses the field's **API value** (the same type as the payload; number fields also accept a JS number), never the display label:

| type | default_value | example |
| --- | --- | --- |
| text | string | `"N/A"` |
| number | number or a decimal string | `0` / `"0"` |
| boolean | boolean | `false` (not `"No"`) |
| date / time / datetime | string | `"2026-01-01"` / `"09:00"` / `"2026-01-01 09:00"` |
| list | string[] | `["A", "B"]` |
| single_choice | a key of `option_map` | `"ON_SALE"` (not `"On sale"`) |
| multiple_choice | array of `option_map` keys | `["ONLINE"]` |

Empty cells fall back to the configured default. `null` / `undefined` (or not configured) means no default: a `required` field then fails with `不能为空`, and an optional field submits `null` (clears the field). Any other configured value — including an empty string `""`, an empty array `[]`, or whitespace-only text — is submitted as-is, and a `required` field with a default no longer fails; configuring an empty default on a required field effectively allows empty values, so make sure this matches your business semantics. The template renders labels automatically (e.g. `ON_SALE` → `On sale`).

## Validation

```ts
import { validateField } from "antd-import-export";

validateField("19.99", {
  key: "price",
  title: "Price",
  type: "number",
  property: { required: false, precision: 2 },
});
// { validateSuccess: true, validateValue: "19.99" }
```

## Components

```tsx
import { ExportButton, ImportButton, exportRowsToFile } from "antd-import-export";

// import: template download, parsing, editable preview, batched submit, row-level errors
<ImportButton
  title="Supplier"
  fieldSchemas={fieldSchemas}
  importRows={(rows) => importSuppliers(rows)}
  onModalClose={refresh}
/>

// export the current filters, paged with a cursor inside the package
<ExportButton
  title="Supplier"
  fieldSchemas={fieldSchemas}
  exportRows={(params) => exportSuppliers({ ...queryForm, ...params })}
/>

// export rows already in memory (e.g. selected rows); downloads immediately
await exportRowsToFile({ title: "Supplier", fieldSchemas, rows: selectedRows });
```

Task state lives as long as the component instance: closing the modal or unmounting the component releases the corresponding import/export task (row states, failures, exported file). No manual cleanup is needed and there is no global cleanup API.

### ImportButton

| prop | type | notes |
| --- | --- | --- |
| `title` | `string` | shared by the template file name, task title and import preview modal title (the button label uses `buttonText`) |
| `fieldSchemas` | `FieldSchema[]` | field definitions |
| `buttonText` | `string` | import button label, defaults to `导入` |
| `batchSize` | `number` | rows per batch, defaults to 20, capped at 200 (backend contract); values below 1 or non-numeric fall back to 20, values above 200 are clamped to 200 |
| `importRows` | `(rows) => Promise<Record<string, unknown>[]>` | submits one batch, returns the same length; **empty object means success** |
| `beforeImport` | `(rows) => void \| Promise<void>` | runs after parsing and before the preview opens (rows are read-only); throw to abort, return values are ignored |
| `afterImport` | `() => void` | fires once when the task ends (completed / failed / canceled), not on pause |
| `onModalClose` | `() => void` | fires once after the modal closes, on task end (completed / failed / canceled) or an early close |

### ExportButton

| prop | type | notes |
| --- | --- | --- |
| `title` | `string` | file name and task title |
| `fieldSchemas` | `FieldSchema[]` | field definitions |
| `buttonText` | `string` | button label, defaults to `导出` |
| `disabled` | `boolean` | disables the export button |
| `exportRows` | `(params) => Promise<{ count, results }>` | cursor paging; **every row needs a numeric `id` and rows must be `id`-ascending** |
| `beforeExport` | `() => void \| Promise<void>` | runs before the task is created; throw to abort |
| `afterExport` | `() => void` | fires once when the task ends (completed / failed / canceled) |
| `onModalClose` | `() => void` | fires once after the modal closes: on task end (completed / failed / canceled) or when the task is cleared externally |

### exportRowsToFile

| option | type | notes |
| --- | --- | --- |
| `title` | `string` | used to build `title_timestamp.xlsx` |
| `fieldSchemas` | `FieldSchema[]` | field definitions |
| `rows` | `object[]` | rows already in memory |

### Import contract

`importRows` returns the per-row outcome of the batch, in the same order as the submitted rows:

| Response | Meaning |
| --- | --- |
| `{}` | the row succeeded |
| `{ "name": ["required"] }` | field-level failure, shown by field in the failed row's "import status" popover |
| `{ "message": "name already exists" }` (key not in the field schema) | the whole row failed; the message is shown as `name already exists` |
| `{ "warehouse": ["not found"] }` (key not in the field schema) | also treated as a whole-row failure; the message is shown as `not found` |
| number of results ≠ number of rows | treated as an API error, task pauses |
| any thrown error (incl. HTTP 4xx/5xx, network) | pauses the whole task, resumable |

Whether an error body key is in the **importable fields for this import** decides the error type: **key in the importable fields → field-level error** (shown by field in the failed row's import-status popover); **anything else (including `importable: false` export-only fields) → whole-row error**, showing the raw message only (no key). Returned error bodies are not special-cased for `detail` / `non_field_errors` or any other backend convention — any backend can adapt its response to this shape inside `importRows`. If `importRows` throws instead, the package prefers `detail` or the first error message from the error response body for the pause notice.

Merged cells are not supported: if the file contains any merged cell the whole file is **rejected** with the affected ranges shown (first 3 plus the total count); unmerge the cells and re-import.

Duplicate header names are not supported: if the same header appears in multiple columns the whole file is **rejected** with the affected columns shown (e.g. `Name (A, C)`); the package cannot tell which column to use. Export-only columns are identified by their field definition (`importable: false`), not by the `(仅导出)` marker text; they are ignored and do not participate in duplicate detection.

A single import file is limited to **20MB** (public constant `MAX_IMPORT_FILE_SIZE`); larger files are rejected up front. The package does not limit the number of rows — the 20,000-row check in the example is a business rule of the host app.

### What `beforeImport` receives

`beforeImport(rows)` runs **after parsing and before the preview opens**; `rows` are the parsed, per-cell validated rows (read-only), useful for validation and telemetry. **Replacing or filtering the preview data via the return value is not supported**: the return value is ignored and the preview always shows every parsed data row.

```ts
import type { ImportRow } from "antd-import-export";

interface ImportRow {
  key: string; // unique row key (assigned in order while parsing)
  rowNumber: number; // the real Excel row number
  values: Record<string, unknown>; // editor values: booleans/single choices are labels, multiple choices are label arrays, lists are semicolon-joined
  errors: Record<string, string>; // field-level validation errors
  taskIndex?: number; // internal: always undefined in beforeImport, ignore it
}
```

| Behavior | Effect |
| --- | --- |
| returns nothing (`void` / `Promise<void>`) | ignored; the preview opens |
| throws | abort; the preview never opens |

> In TypeScript, returning any other value is a compile error (the old `ImportRow[]` return is a breaking change); in plain JS the return value is ignored and a `console.warn` is printed on each such call.

```tsx
// abort with a message
beforeImport={(rows) => {
  if (rows.length > 20000) {
    throw new Error(`too many rows: ${rows.length}, limit 20,000`);
  }
}}
```

### Export contract

`exportRows` fetches one batch at a time and returns:

| Field | Type | Notes |
| --- | --- | --- |
| `count` | `number` | total rows under the current filters, used for progress |
| `results` | `object[]` | rows of this page; **every row needs a numeric `id`**, and **rows must be sorted by `id` ascending** for the cursor |

Paging is driven by the package, so `exportRows` only ever receives:

| Call | `params` |
| --- | --- |
| first page | `{}` |
| following pages | `{ cursor_id: id of the last row of the previous page }` |

An empty `results` array ends the task; if the first page is already empty, the task fails with `没有可导出的数据`.

`results` must be returned with `id` **ascending**; the package uses the last `id` of the page as the next `cursor_id`. Pages must not overlap (the first `id` of the next page must be greater than the last `id` of the previous page). If the next page's `id` does not strictly increase (e.g. the API ignores the cursor and repeats the same page), the task fails with a hint to check `cursor_id` paging.

### When cancel and pause take effect

Cancel and pause never abort an in-flight request — they take effect once the current step finishes:

| Current state | What cancel / pause does |
| --- | --- |
| export while fetching | cancel: enters "canceled" after the current data request completes |
| export while generating the file | cancel is not supported (the button is disabled); the task completes normally |
| import while submitting | cancel: enters "canceled" after in-flight batches finish; pause: enters "paused" afterwards, or completes directly if no rows remain and there are no failures/rows to fix |
| import already paused | cancel takes effect immediately |

## Backend adaptation

The package does not bind to a request library or backend framework. The host app only needs to adapt its responses to these minimal contracts inside the callbacks.

### `importRows`

- Input: a batch of validated row payloads;
- Output: an array with the **same length**; `{}` means the row succeeded;
- Error-body key in the importable fields for this import → field-level error; otherwise → whole-row error (message shown).

```ts
// any backend response -> generic error body
importRows: async (rows) => {
  const result = await api.importRows(rows);
  return result.items.map((item) => (item.ok ? {} : { message: item.errorMessage }));
};
```

If the request library throws, just `throw`; the task pauses (HTTP status codes are recognized when available).

### `exportRows`

- Input: `{}` for the first page, `{ cursor_id: number }` for following pages;
- Output: `{ count, results }`; every row in `results` must have a **numeric `id`**, returned in ascending `id` order;
- The cursor is driven by the package: `cursor_id` is the last `id` of the previous page, and pages must not overlap.

Other paging styles need adaptation. Example with offset paging:

```ts
exportRows: async ({ cursor_id }) => {
  const offset = typeof cursor_id === "number" ? cursor_id : 0;
  const page = await api.list({ offset, limit: 20 });
  return {
    count: page.total,
    // add a monotonically increasing numeric id used as the cursor
    results: page.list.map((row, index) => ({ ...row, id: offset + index + 1 })),
  };
};
```

### Request error objects

If your request library throws errors that are not shaped like `{ status, data }` / `{ response: { status, data } }`, wrap them into that shape for better messages; otherwise the package falls back to `error.message`.

## Public API

- Components: `ImportButton`, `ExportButton`
- Functions: `exportRowsToFile`, `validateField`, single-type validators (`validateTextField` / `validateNumberField` / `validateBooleanField` / `validateDateField` / `validateTimeField` / `validateDateTimeField` / `validateListField` / `validateSingleChoiceField` / `validateMultipleChoiceField`)
- Constants: `MAX_IMPORT_FILE_SIZE`, `MULTI_VALUE_SEPARATOR`
- Utilities: `importableFields`, `joinMultiValues`, `splitMultiValues`
- Types: `FieldSchema` and its per-type variants, `ImportRow`, `ImportRowResult`, `ImportRowErrorBody`, `ImportRowFieldError`, `PagedData`, `ExportRowsToFileOptions`, `ImportButtonProps`, `ExportButtonProps`, `ValidateResult`

## Development

```bash
npm install
npm run dev              # watch build
npm run preview          # build, then start the demo
npm run verify           # release gate: lint + tests + build + preview/test/consumer type checks
```

## License

MIT
