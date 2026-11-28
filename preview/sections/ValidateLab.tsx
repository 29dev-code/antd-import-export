import { Input } from "antd";
import { validateField } from "antd-import-export";
import type { FieldSchema } from "antd-import-export";
import { useState } from "react";

interface LabCase {
  key: string;
  label: string;
  value: string;
  hint: string;
  meta: string[];
  schema: FieldSchema;
}

const CASES: LabCase[] = [
  {
    key: "number",
    label: "number",
    value: "1234.50",
    hint: "小数位上限 2，总位数上限 6（整数最多 4 位），取值 0–10000。试试 1234.567、1e3、0x10。",
    meta: ["precision 2", "max_digits 6", "min 0", "max 10000"],
    schema: {
      key: "v",
      title: "月结额度",
      type: "number",
      property: { required: true, precision: 2, max_digits: 6, min_value: 0, max_value: 10000, default_value: null },
    },
  },
  {
    key: "text",
    label: "text",
    value: "润泽材料",
    hint: "必填，最多 6 个字符。长度按 Unicode 码点计算，组合 emoji 可能算多个。",
    meta: ["required", "max_length 6"],
    schema: {
      key: "v",
      title: "名称",
      type: "text",
      property: { required: true, max_length: 6, default_value: null },
    },
  },
  {
    key: "date",
    label: "date",
    value: "2026-03-01",
    hint: "严格 4-2-2，且必须是真实日期。试试 2026/3/1、2026-02-30。",
    meta: ["required", "YYYY-MM-DD"],
    schema: {
      key: "v",
      title: "合作起始",
      type: "date",
      property: { required: true, default_value: null },
    },
  },
  {
    key: "time",
    label: "time",
    value: "9:05",
    hint: "小时可 1 位，分秒必须 2 位；输出补零，秒为 0 时不带秒。",
    meta: ["required", "H:mm / HH:mm(:ss)"],
    schema: {
      key: "v",
      title: "每日截单",
      type: "time",
      property: { required: true, default_value: null },
    },
  },
  {
    key: "datetime",
    label: "datetime",
    value: "2026-03-01 9:05",
    hint: "日期 + 空白 + 时间，中间允许多个空格；日期部分规则同 date。",
    meta: ["required", "YYYY-MM-DD HH:mm(:ss)"],
    schema: {
      key: "v",
      title: "最近对账",
      type: "datetime",
      property: { required: true, default_value: null },
    },
  },
  {
    key: "boolean",
    label: "boolean",
    value: "启用",
    hint: "单元格内容必须与 true_label 或 false_label 完全一致，输出真正的布尔值。",
    meta: ["true_label 启用", "false_label 停用"],
    schema: {
      key: "v",
      title: "启用",
      type: "boolean",
      property: { required: true, true_label: "启用", false_label: "停用", default_value: null },
    },
  },
  {
    key: "list",
    label: "list",
    value: "张伟;李娜",
    hint: "中英文分号都能分隔，最多 3 项，单项最多 4 个字符。首尾空白会忽略。",
    meta: ["list_max_length 3", "text_max_length 4"],
    schema: {
      key: "v",
      title: "联系人",
      type: "list",
      property: { required: true, list_max_length: 3, text_max_length: 4 },
    },
  },
  {
    key: "single_choice",
    label: "single_choice",
    value: "原料",
    hint: "填 option_map 的展示文案，接口值取对应的 key。试试直接填 RAW。",
    meta: ["RAW → 原料", "PACK → 包材"],
    schema: {
      key: "v",
      title: "供应类别",
      type: "single_choice",
      property: { required: true, option_map: { RAW: "原料", PACK: "包材" }, default_value: null },
    },
  },
  {
    key: "multiple_choice",
    label: "multiple_choice",
    value: "原料;包材",
    hint: "分隔规则同 list，每一项都要能在 option_map 里找到对应文案。",
    meta: ["RAW → 原料", "PACK → 包材"],
    schema: {
      key: "v",
      title: "供应范围",
      type: "multiple_choice",
      property: { required: true, option_map: { RAW: "原料", PACK: "包材" } },
    },
  },
];

export default function ValidateLab() {
  const [activeKey, setActiveKey] = useState<string>("number");
  const current = CASES.find((item) => item.key === activeKey) ?? CASES[0];
  const [input, setInput] = useState<string>(current.value);
  const result = validateField(input, current.schema);

  const selectCase = (next: LabCase) => {
    setActiveKey(next.key);
    setInput(next.value);
  };

  return (
    <div className="lab">
      <div className="lab-switch" role="group" aria-label="选择字段类型">
        {CASES.map((item) => (
          <button
            type="button"
            className="lab-item"
            key={item.key}
            aria-pressed={item.key === activeKey}
            onClick={() => selectCase(item)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="lab-main">
        <p className="lab-hint">{current.hint}</p>
        <div className="lab-input">
          <Input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="输入单元格里的内容"
            aria-label="待校验的单元格内容"
          />
          <button type="button" className="mock-btn" onClick={() => setInput(current.value)}>
            填入示例
          </button>
        </div>
        <div className="lab-meta">
          {current.meta.map((item) => (
            <span className="lab-chip" key={item}>
              {item}
            </span>
          ))}
        </div>
        <div className={`lab-result${result.validateSuccess ? " lab-result--ok" : " lab-result--err"}`}>
          <b>{result.validateSuccess ? "✓ 校验通过" : "✕ 校验未通过"}</b>
          {"  "}
          {result.validateSuccess
            ? `{ validateValue: ${JSON.stringify(result.validateValue)} }`
            : `{ validateMessage: ${JSON.stringify(result.validateMessage)} }`}
        </div>
        <p className="lab-hint">
          这就是 <code>validateField</code> 的真实返回。导入解析、预览编辑、提交前组装 payload 都走同一个校验入口。
        </p>
      </div>
    </div>
  );
}
