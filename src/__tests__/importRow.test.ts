import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import type {
  FieldSchema,
  ListFieldSchema,
  MultipleChoiceFieldSchema,
  NumberFieldSchema,
  SingleChoiceFieldSchema,
  TextFieldSchema,
  TimeFieldSchema,
} from "../core/schema";
import { toEditorText, toEditorValue, toRawEditorValue } from "../core/excel/importEditor";
import type { ImportRow } from "../core/excel/importRow";
import { buildImportPayload, validateImportValues } from "../core/excel/importRow";

const textField: TextFieldSchema = {
  key: "name",
  title: "名称",
  type: "text",
  property: { required: true, max_length: 20, default_value: null },
};

const singleChoiceField: SingleChoiceFieldSchema = {
  key: "status",
  title: "状态",
  type: "single_choice",
  property: { required: false, option_map: { ON_SALE: "在售", OFF_SALE: "停售" } },
};

const multipleChoiceField: MultipleChoiceFieldSchema = {
  key: "channels",
  title: "渠道",
  type: "multiple_choice",
  property: { required: false, option_map: { ONLINE: "线上", OFFLINE: "线下" } },
};

const listField: ListFieldSchema = {
  key: "barcodes",
  title: "条码",
  type: "list",
  property: { required: false, list_max_length: 3, text_max_length: 8 },
};

const booleanField: FieldSchema = {
  key: "is_enabled",
  title: "启用",
  type: "boolean",
  property: { required: false, true_label: "是", false_label: "否" },
};

const numberField: NumberFieldSchema = {
  key: "amount",
  title: "金额",
  type: "number",
  property: { required: false, precision: 0, max_digits: 20 },
};

const timeField: TimeFieldSchema = {
  key: "open_time",
  title: "营业时间",
  type: "time",
  property: { required: false },
};

const singleChoiceWithDefault: SingleChoiceFieldSchema = {
  ...singleChoiceField,
  property: { ...singleChoiceField.property, default_value: "ON_SALE" },
};

const multipleChoiceWithDefault: MultipleChoiceFieldSchema = {
  ...multipleChoiceField,
  property: { ...multipleChoiceField.property, default_value: ["ONLINE", "OFFLINE"] },
};

function makeRow(values: Record<string, unknown>): ImportRow {
  return { key: "0", rowNumber: 2, values, errors: {} };
}

describe("接口值转编辑器值", () => {
  it("布尔转成配置的文案", () => {
    expect(toEditorValue(booleanField, true)).toBe("是");
    expect(toEditorValue(booleanField, false)).toBe("否");
  });

  it("单选与多选把内部值换成文案", () => {
    expect(toEditorValue(singleChoiceField, "ON_SALE")).toBe("在售");
    expect(toEditorValue(multipleChoiceField, ["ONLINE", "OFFLINE"])).toEqual(["线上", "线下"]);
  });

  it("列表用分号拼接", () => {
    expect(toEditorValue(listField, ["A", "B"])).toBe("A;B");
  });

  it("空值返回空串, 数字和文本都转成字符串", () => {
    expect(toEditorValue(textField, null)).toBe("");
    expect(toEditorValue(singleChoiceField, null)).toBeUndefined();
    expect(toEditorValue(textField, 12)).toBe("12");
    expect(toEditorValue(numberField, 123)).toBe("123");
    expect(toEditorValue(numberField, new Decimal("9007199254740993"))).toBe("9007199254740993");
  });
});

describe("原始单元格文本转编辑器值", () => {
  it("多选按中英文分号拆分", () => {
    expect(toRawEditorValue(multipleChoiceField, "线上；线下")).toEqual(["线上", "线下"]);
  });

  it("多选空值为空数组, 其他类型为空串", () => {
    expect(toRawEditorValue(multipleChoiceField, null)).toEqual([]);
    expect(toRawEditorValue(textField, null)).toBe("");
  });
});

describe("编辑器值转校验文本", () => {
  it("多选与列表用英文分号拼接", () => {
    expect(toEditorText(multipleChoiceField, ["线上", "线下"])).toBe("线上;线下");
    expect(toEditorText(listField, ["A", "B"])).toBe("A;B");
  });

  it("空值为空串", () => {
    expect(toEditorText(textField, null)).toBe("");
  });
});

describe("buildImportPayload", () => {
  it("按字段定义把展示值转成接口值", () => {
    const payload = buildImportPayload(
      makeRow({ name: "张三", status: "在售", channels: ["线上", "线下"] }),
      [textField, singleChoiceField, multipleChoiceField],
      ["name", "status", "channels"]
    );

    expect(payload).toEqual({ name: "张三", status: "ON_SALE", channels: ["ONLINE", "OFFLINE"] });
  });

  it("文件里没有的列不提交, 保持不修改语义", () => {
    const payload = buildImportPayload(makeRow({ name: "张三", status: "在售" }), [textField, singleChoiceField], ["name"]);

    expect(payload).toEqual({ name: "张三" });
    expect("status" in payload).toBe(false);
  });

  it("校验不通过时抛出该字段的错误信息", () => {
    expect(() => buildImportPayload(makeRow({ name: "" }), [textField], ["name"])).toThrow("不能为空");
  });

  it("空值使用内部默认值, 不提交选项文案", () => {
    const payload = buildImportPayload(
      makeRow({}),
      [singleChoiceWithDefault, multipleChoiceWithDefault],
      ["status", "channels"]
    );

    expect(payload).toEqual({ status: "ON_SALE", channels: ["ONLINE", "OFFLINE"] });
  });

  it("number 字段提交精确十进制字符串", () => {
    const payload = buildImportPayload(makeRow({ amount: "123456789012345678" }), [numberField], ["amount"]);

    expect(payload).toEqual({ amount: "123456789012345678" });
  });
});

describe("validateImportValues", () => {
  it("editor 模式返回规范化的编辑器值和错误", () => {
    const result = validateImportValues(
      { name: "张三", status: "在售", channels: ["线上", "线下"] },
      [textField, singleChoiceField, multipleChoiceField],
      ["name", "status", "channels"],
      "editor"
    );

    expect(result).toEqual({
      values: { name: "张三", status: "在售", channels: ["线上", "线下"] },
      errors: {},
    });
  });

  it("editor 模式会把时间补零规范化", () => {
    expect(validateImportValues({ open_time: "9:05" }, [timeField], ["open_time"], "editor").values).toEqual({
      open_time: "09:05",
    });
  });

  it("parse 模式失败时保留原始编辑器值", () => {
    const result = validateImportValues(
      { name: null, channels: "线上；未知" },
      [textField, multipleChoiceField],
      ["name", "channels"],
      "parse"
    );

    expect(result.values.name).toBe("");
    expect(result.values.channels).toEqual(["线上", "未知"]);
    expect(result.errors.name).toBe("不能为空");
    expect(result.errors.channels).toContain("内容必须是");
  });

  it("payload 模式成功时返回接口值, 失败时抛错", () => {
    expect(
      validateImportValues({ name: "张三", status: "在售" }, [textField, singleChoiceField], ["name", "status"], "payload")
        .values
    ).toEqual({ name: "张三", status: "ON_SALE" });
    expect(() => validateImportValues({ name: "" }, [textField], ["name"], "payload")).toThrow("不能为空");
  });
});
