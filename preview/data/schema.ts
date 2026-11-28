import type { FieldSchema } from "antd-import-export";

/** 示例业务对象: 供应商档案 */
export interface Supplier {
  id: number;
  number: string;
  name: string;
  category: string;
  settlement: string[];
  active: boolean;
  signed_on: string | null;
  cutoff: string | null;
  credit: string;
  contacts: string[];
  updated_at: string | null;
}

/**
 * 示例字段定义: 覆盖 9 种字段类型, 并演示 importable: false。
 * 数组顺序即列顺序; 导入模板、解析校验、导出表头都由它派生。
 */
export const fieldSchemas: FieldSchema[] = [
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
  {
    key: "category",
    title: "供应类别",
    type: "single_choice",
    property: {
      required: true,
      option_map: { RAW: "原料", PACK: "包材", SERVICE: "服务" },
      default_value: null,
    },
  },
  {
    key: "settlement",
    title: "结算方式",
    type: "multiple_choice",
    property: {
      required: false,
      option_map: { MONTHLY: "月结", CASH: "现结", PREPAID: "预付" },
      default_value: ["MONTHLY"],
    },
  },
  {
    key: "active",
    title: "启用",
    type: "boolean",
    property: { required: false, true_label: "启用", false_label: "停用", default_value: true },
  },
  {
    key: "signed_on",
    title: "合作起始",
    type: "date",
    property: { required: false, default_value: null },
  },
  {
    key: "cutoff",
    title: "每日截单",
    type: "time",
    property: { required: false, default_value: "18:00" },
  },
  {
    key: "credit",
    title: "月结额度",
    type: "number",
    property: { required: false, precision: 2, max_digits: 12, min_value: 0, max_value: 1000000, default_value: 0 },
  },
  {
    key: "contacts",
    title: "联系人",
    type: "list",
    property: { required: false, list_max_length: 3, text_max_length: 12, default_value: [] },
  },
  {
    key: "updated_at",
    title: "最近对账",
    type: "datetime",
    importable: false,
    property: { required: false, default_value: null },
  },
];

const CATEGORIES = ["RAW", "PACK", "SERVICE"];
const SETTLEMENTS = [["MONTHLY"], ["CASH"], ["PREPAID", "MONTHLY"]];
const CUTOFFS = ["18:00", "17:30", "20:00"];
const UPDATED_TIMES = ["09:30", "14:05", "17:45"];
const CONTACT_GROUPS = [["张伟"], ["李娜", "王强"], ["陈静"]];
const NAME_PREFIX = [
  "恒昌",
  "润泽",
  "东源",
  "天成",
  "嘉禾",
  "新叶",
  "远航",
  "金石",
  "瑞丰",
  "清泉",
  "博远",
  "合盛",
  "正泰",
  "万象",
  "联诚",
  "康达",
];
const NAME_SUFFIX = ["材料", "包装", "物流", "机电", "化工", "食品", "纺织", "五金"];

function pad(value: number, length: number) {
  return String(value).padStart(length, "0");
}

/** 128 条演示数据: 全部字段都是契约内值, 可直接导出再导入 */
export const seedSuppliers: Supplier[] = Array.from({ length: 128 }, (_, index) => ({
  id: index + 1,
  number: `SUP-${pad(index + 1, 4)}`,
  name:
    index === 0
      ? "已存在的供应商"
      : `${NAME_PREFIX[index % NAME_PREFIX.length]}${NAME_SUFFIX[Math.floor(index / NAME_PREFIX.length) % NAME_SUFFIX.length]}`,
  category: CATEGORIES[index % CATEGORIES.length],
  settlement: [...SETTLEMENTS[index % SETTLEMENTS.length]],
  active: index % 6 !== 0,
  signed_on: `2024-${pad((index % 12) + 1, 2)}-${pad((index % 27) + 1, 2)}`,
  cutoff: CUTOFFS[index % CUTOFFS.length],
  credit: (20000 + ((index * 7919) % 300000)).toFixed(2),
  contacts: [...CONTACT_GROUPS[index % CONTACT_GROUPS.length]],
  updated_at: `2026-11-${pad((index % 27) + 1, 2)} ${UPDATED_TIMES[index % UPDATED_TIMES.length]}`,
}));

/** 字段定义的节选(文档展示用), 与实际 schema 的前三项一致 */
export const schemaSnippet = `import type { FieldSchema } from "antd-import-export";

const fieldSchemas: FieldSchema[] = [
  {
    key: "number",              // 接口字段名, 也是行级错误回填的依据
    title: "编号",              // Excel 表头 / 模板列名 / 预览列标题
    type: "text",
    property: { required: false, max_length: 20, default_value: null },
  },
  {
    key: "name",
    title: "名称",
    type: "text",
    property: { required: true, max_length: 60, default_value: null },
  },
  {
    key: "category",
    title: "供应类别",
    type: "single_choice",
    property: {
      required: true,
      // key 是接口内部值(唯一), value 是 Excel 里的文案(也必须唯一)
      option_map: { RAW: "原料", PACK: "包材", SERVICE: "服务" },
      default_value: null,
    },
  },
  // ...
];`;
