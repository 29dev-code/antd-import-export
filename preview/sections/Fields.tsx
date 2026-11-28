import PropTable from "../components/PropTable";
import type { PropRow } from "../components/PropTable";
import Section from "../components/Section";
import { SCHEMA_SNIPPET } from "../data/snippets";
import CodeBlock from "../components/CodeBlock";
import ValidateLab from "./ValidateLab";

const SCHEMA_FIELDS: PropRow[] = [
  {
    name: "key",
    type: "string",
    required: "是",
    range: "唯一",
    description: "接口字段名。行级错误按它回填，payload 用它做键。",
    example: '"name"',
  },
  {
    name: "title",
    type: "string",
    required: "是",
    range: "唯一，不能重复",
    description: "Excel 表头，也是模板列名和预览列标题。列的匹配只认它。",
    example: '"名称"',
  },
  {
    name: "type",
    type: "9 种字面量",
    required: "是",
    range: "见下表",
    description: "决定 Excel 里怎么写、怎么校验、校验后是什么类型。",
    example: '"single_choice"',
  },
  {
    name: "property",
    type: "object",
    required: "是",
    range: "按类型取参数",
    description: "该类型的参数集合，字段随 type 变化，见下方属性表。",
    example: "{ required: true }",
  },
  {
    name: "importable",
    type: "boolean",
    required: "否",
    range: "默认 true",
    description: "设 false 表示只导出：不进模板、不参与导入，导出仍占一列。",
    example: "false",
  },
];

const PROPERTY_ROWS: PropRow[] = [
  {
    name: "required",
    type: "boolean",
    required: "否",
    range: "默认 false · 全部类型",
    description: "必填。为 true 时空单元格直接判为校验失败。",
  },
  {
    name: "default_value",
    type: "按类型",
    required: "否",
    range: "默认 null · 全部类型",
    description: "新增行与空值的回填值，必须写接口值而不是 Excel 文案。",
    example: '["MONTHLY"]',
  },
  {
    name: "max_length",
    type: "number",
    required: "否",
    range: "text",
    description: "字符上限，按 Unicode 码点计算。",
    example: "60",
  },
  {
    name: "precision",
    type: "number",
    required: "否",
    range: "number",
    description: "小数位上限；超出即校验失败，不会四舍五入。",
    example: "2",
  },
  {
    name: "max_digits",
    type: "number",
    required: "否",
    range: "number",
    description: "总位数上限（整数位 + 小数位）。",
    example: "12",
  },
  {
    name: "min_value / max_value",
    type: "number",
    required: "否",
    range: "number",
    description: "取值范围，闭区间。",
    example: "0 / 1000000",
  },
  {
    name: "option_map",
    type: "Record<string, string>",
    required: "是",
    range: "single_choice / multiple_choice",
    description: "键是接口值（唯一），值是 Excel 文案（也必须唯一）。方向不能反。",
    example: '{ RAW: "原料" }',
  },
  {
    name: "list_max_length",
    type: "number",
    required: "否",
    range: "list / multiple_choice",
    description: "最多几项。",
    example: "3",
  },
  {
    name: "text_max_length",
    type: "number",
    required: "否",
    range: "list / multiple_choice",
    description: "每项最多几个字符。",
    example: "12",
  },
  {
    name: "true_label / false_label",
    type: "string",
    required: "否",
    range: "boolean",
    description: "单元格里必须一字不差，否则校验失败。",
    example: '"启用" / "停用"',
  },
];

const TYPES = [
  ["text", "任意文字", "string", "超 max_length 报错，首尾空白自动去掉"],
  ["number", "1234.50", "number", "不接受 1e3、千分位、货币符号"],
  ["boolean", "启用 / 停用", "true · false", "必须与 true_label / false_label 完全一致"],
  ["date", "2026-03-01", '"2026-03-01"', "严格 4-2-2，且必须是真实日期"],
  ["time", "9:05 / 09:05:30", '"09:05"', "小时可 1 位，分秒必须 2 位，输出补零"],
  ["datetime", "2026-03-01 9:05", '"2026-03-01 09:05"', "日期 + 空格 + 时间，日期规则同 date"],
  ["list", "张伟;李娜", "string[]", "中英文分号都能分隔，首尾空白忽略"],
  ["single_choice", "原料", '"RAW"', "填文案，自动转成对应的接口值；填 RAW 会报错"],
  ["multiple_choice", "原料;包材", '["RAW", "PACK"]', "分隔规则同 list，每一项都要能映射"],
];

const NOTES = [
  ["日期时间只有一个口径", "只认 YYYY-MM-DD / HH:mm，不要写 2026/3/1 这类本地化格式。"],
  ["分号是分隔符，不是内容", "list 与多选的单个值里不能含分号，也不做转义。"],
  ["列的匹配只认 title", "与列顺序无关；文件里没有的列不会被提交，也就是「不修改」。"],
];

export default function Fields() {
  return (
    <Section
      id="fields"
      index="02"
      eyebrow="Schema"
      title="一份定义，说清所有列"
      lede="模板、校验、预览、payload、导出表头都从同一个数组派生。"
    >
      <CodeBlock code={SCHEMA_SNIPPET} title="FieldSchema" />

      <PropTable rows={SCHEMA_FIELDS} />

      <h3 className="sub-title">9 种字段类型</h3>
      <div className="table-wrap">
        <table className="type-table">
          <thead>
            <tr>
              <th>type</th>
              <th>Excel 里写</th>
              <th>得到</th>
              <th>规则</th>
            </tr>
          </thead>
          <tbody>
            {TYPES.map(([type, input, output, rule]) => (
              <tr key={type}>
                <td data-label="type">
                  <code className="prop-name">{type}</code>
                </td>
                <td data-label="Excel 里写">
                  <code>{input}</code>
                </td>
                <td data-label="得到">
                  <code className="ok-code">{output}</code>
                </td>
                <td data-label="规则">{rule}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="sub-title">property 里能写什么</h3>
      <PropTable
        rows={PROPERTY_ROWS}
        columns={{ name: "属性", type: "类型", required: "必填", range: "默认 / 适用", description: "含义与示例" }}
      />

      <h3 className="sub-title">三个容易踩的约定</h3>
      <ul className="notes">
        {NOTES.map(([title, text]) => (
          <li key={title}>
            <b>{title}</b>
            <span>{text}</span>
          </li>
        ))}
      </ul>

      <h3 className="sub-title">试一下校验</h3>
      <ValidateLab />
    </Section>
  );
}
