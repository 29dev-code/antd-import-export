import type { ReactNode } from "react";

export interface PropRow {
  name: string;
  type: string;
  required: "是" | "否";
  range: ReactNode;
  description: ReactNode;
  example?: ReactNode;
}

interface PropTableProps {
  rows: PropRow[];
  columns?: { name: string; type: string; required: string; range: string; description: string };
}

const DEFAULT_COLUMNS = {
  name: "字段",
  type: "类型",
  required: "必填",
  range: "取值范围 / 默认",
  description: "含义与示例",
};

export default function PropTable({ rows, columns = DEFAULT_COLUMNS }: PropTableProps) {
  return (
    <div className="table-wrap">
      <table className="prop-table">
        <thead>
          <tr>
            <th>{columns.name}</th>
            <th>{columns.type}</th>
            <th>{columns.required}</th>
            <th>{columns.range}</th>
            <th>{columns.description}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td data-label={columns.name}>
                <code className="prop-name">{row.name}</code>
              </td>
              <td data-label={columns.type}>
                <code className="prop-type">{row.type}</code>
              </td>
              <td data-label={columns.required}>
                <span className={row.required === "是" ? "req req--yes" : "req"}>{row.required}</span>
              </td>
              <td className="prop-range" data-label={columns.range}>
                {row.range}
              </td>
              <td data-label={columns.description}>
                <div className="prop-desc">{row.description}</div>
                {row.example ? (
                  <div className="prop-example">
                    <span>例</span>
                    <code>{row.example}</code>
                  </div>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
