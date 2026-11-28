/** 安装与最小示例代码: Hero 与「开始使用」共用, 避免两处维护 */

export const INSTALL_CODE = `npm i antd-import-export`;

export const INSTALL_NOTE = "react ≥ 18.2 · antd ≥ 6 · @ant-design/icons ≥ 5";

export const MINIMAL_CODE = `import { App } from "antd";
import { ExportButton, ImportButton } from "antd-import-export";
import type { FieldSchema } from "antd-import-export";

const fieldSchemas: FieldSchema[] = [
  { key: "name", title: "名称", type: "text",
    property: { required: true, max_length: 60, default_value: null } },
];

export default function Page() {
  return (
    <App>            {/* 必须: 组件靠它取 message / modal */}
      <ImportButton
        title="供应商"
        fieldSchemas={fieldSchemas}
        importRows={async (rows) => {
          const result = await api.importSuppliers(rows);
          // 返回等长数组: {} 成功 / { 字段key: 文案 } 字段错误 / { message } 整行错误
          return result.items.map((item) => (item.ok ? {} : { message: item.message }));
        }}
      />
      <ExportButton
        title="供应商"
        fieldSchemas={fieldSchemas}
        // 第一页 {}, 之后 { cursor_id: 上一页最后一条 id }
        exportRows={({ cursor_id }) => api.listSuppliers({ cursor_id, limit: 20 })}
      />
    </App>
  );
}`;

export const IMPORT_ROWS_SHAPE = `type ImportRowErrorBody = Record<string, unknown>;

// 一批返回一个数组, 顺序与入参一致
importRows: (rows: Record<string, unknown>[]) => Promise<ImportRowErrorBody[]>

// {}                         -> 该行成功
// { name: "不能为空" }        -> 字段错误 (key 在本次可导入字段里)
// { message: "编码重复" }     -> 整行错误 (key 不是字段)`;

export const EXPORT_ROWS_SHAPE = `// 游标分页, 不依赖 offset / page
exportRows: (params: { cursor_id?: number }) => Promise<{ count: number; results: object[] }>

// 第一页: exportRows({})
// 之后:   exportRows({ cursor_id: 上一页最后一条 id })
// 要求:   每行有数字 id, 同页严格升序, 下一页不重叠`;

export const SCHEMA_SNIPPET = `const fieldSchemas: FieldSchema[] = [
  {
    key: "name",          // 接口字段名, 行级错误回填的依据
    title: "名称",        // Excel 表头 / 模板列名 / 预览列标题
    type: "text",
    property: { required: true, max_length: 60, default_value: null },
  },
  {
    key: "category",
    title: "供应类别",
    type: "single_choice",
    // key 是接口内部值(唯一), value 是 Excel 里的文案(也必须唯一)
    property: { required: true, option_map: { RAW: "原料", PACK: "包材" }, default_value: null },
  },
  {
    key: "updated_at",
    title: "最近对账",
    type: "datetime",
    importable: false,    // 只导出, 不参与导入与模板
    property: { required: false, default_value: null },
  },
];`;
