import { describe, expect, it } from "vitest";

import type {
  BooleanFieldSchema,
  DateFieldSchema,
  DateTimeFieldSchema,
  ListFieldSchema,
  MultipleChoiceFieldSchema,
  NumberFieldSchema,
  SingleChoiceFieldSchema,
  TextFieldSchema,
  TimeFieldSchema,
} from "../core/schema";
import { validateImportValues } from "../core/excel/importRow";
import {
  validateDateField,
  validateDateTimeField,
  validateField,
  validateListField,
  validateMultipleChoiceField,
  validateTimeField,
} from "../core/schema/validate";

const textField = (property: Partial<TextFieldSchema["property"]> = {}): TextFieldSchema => ({
  key: "name",
  title: "名称",
  type: "text",
  property: { required: false, max_length: 20, default_value: null, ...property },
});

const numberField = (property: Partial<NumberFieldSchema["property"]> = {}): NumberFieldSchema => ({
  key: "price",
  title: "价格",
  type: "number",
  property: { required: false, precision: 2, ...property },
});

const booleanField = (): BooleanFieldSchema => ({
  key: "is_enabled",
  title: "启用",
  type: "boolean",
  property: { required: false, true_label: "是", false_label: "否" },
});

const dateField = (): DateFieldSchema => ({
  key: "valid_date",
  title: "生效日期",
  type: "date",
  property: { required: false },
});

const dateTimeField = (): DateTimeFieldSchema => ({
  key: "create_time",
  title: "创建时间",
  type: "datetime",
  property: { required: false },
});

const timeField = (): TimeFieldSchema => ({
  key: "open_time",
  title: "营业时间",
  type: "time",
  property: { required: false },
});

const listField = (property: Partial<ListFieldSchema["property"]> = {}): ListFieldSchema => ({
  key: "barcodes",
  title: "条码",
  type: "list",
  property: { required: false, list_max_length: 3, text_max_length: 8, ...property },
});

const singleChoiceField = (): SingleChoiceFieldSchema => ({
  key: "status",
  title: "状态",
  type: "single_choice",
  property: { required: false, option_map: { ON_SALE: "在售", OFF_SALE: "停售" } },
});

const multipleChoiceField = (): MultipleChoiceFieldSchema => ({
  key: "channels",
  title: "渠道",
  type: "multiple_choice",
  property: { required: false, option_map: { ONLINE: "线上", OFFLINE: "线下" } },
});

const singleChoiceFieldWithDefault = (defaultValue: string, required = false): SingleChoiceFieldSchema => ({
  ...singleChoiceField(),
  property: { ...singleChoiceField().property, required, default_value: defaultValue },
});

const multipleChoiceFieldWithDefault = (defaultValue: string[], required = false): MultipleChoiceFieldSchema => ({
  ...multipleChoiceField(),
  property: { ...multipleChoiceField().property, required, default_value: defaultValue },
});

const requiredMultipleChoiceField = (): MultipleChoiceFieldSchema => ({
  ...multipleChoiceField(),
  property: { ...multipleChoiceField().property, required: true },
});

describe("validateField 空值", () => {
  it("必填字段为空时报错", () => {
    expect(validateField(null, textField({ required: true }))).toEqual({
      validateSuccess: false,
      validateMessage: "不能为空",
    });
  });

  it("非必填字段为空时取默认值", () => {
    expect(validateField(null, textField({ default_value: "默认名称" }))).toEqual({
      validateSuccess: true,
      validateValue: "默认名称",
    });
  });
});

describe("validateField 文本", () => {
  it("超出 max_length 时报错", () => {
    expect(validateField("abcdef", textField({ max_length: 5 })).validateSuccess).toBe(false);
  });

  it("边界值可以通过", () => {
    expect(validateField("abcde", textField({ max_length: 5 }))).toEqual({
      validateSuccess: true,
      validateValue: "abcde",
    });
  });

  it("长度按 Unicode 码点计算, emoji 不会被算成两个字符", () => {
    expect(validateField("😀😀😀", textField({ max_length: 3 }))).toEqual({
      validateSuccess: true,
      validateValue: "😀😀😀",
    });
    expect(validateField("😀😀😀😀", textField({ max_length: 3 })).validateSuccess).toBe(false);
    expect(validateField("😀😀😀", listField({ text_max_length: 3 }))).toEqual({
      validateSuccess: true,
      validateValue: ["😀😀😀"],
    });
    expect(validateField("😀😀😀😀", listField({ text_max_length: 3 })).validateSuccess).toBe(false);
  });
});

describe("validateField 数字", () => {
  it("精度按十进制位数判断, 不受浮点误差影响", () => {
    expect(validateField("19.99", numberField())).toEqual({ validateSuccess: true, validateValue: "19.99" });
    expect(validateField("19.999", numberField()).validateSuccess).toBe(false);
  });

  it("大整数不丢精度", () => {
    const schema = numberField({ precision: 0, max_digits: 20 });
    expect(validateField("123456789012345678", schema)).toEqual({
      validateSuccess: true,
      validateValue: "123456789012345678",
    });
  });

  it("整数位超过 max_digits - precision 时报错", () => {
    const schema = numberField({ max_digits: 5, precision: 2 });
    expect(validateField("123.45", schema).validateSuccess).toBe(true);
    expect(validateField("1234.5", schema).validateSuccess).toBe(false);
  });

  it("整数位按十进制指数计算, 指数写法不会触发超大字符串分配", () => {
    const schema = numberField({ max_digits: 6, precision: 2 });

    expect(validateField("1e3", schema)).toEqual({ validateSuccess: true, validateValue: "1000" });
    expect(validateField("9999.99", schema).validateSuccess).toBe(true);
    expect(validateField("-9999.99", schema).validateSuccess).toBe(true);
    expect(validateField("0.5", schema).validateSuccess).toBe(true);
    expect(validateField("-0", schema).validateSuccess).toBe(true);
    expect(validateField("10000", schema)).toEqual({ validateSuccess: false, validateMessage: "整数部分不能超过 4 位" });
    expect(validateField("1e6", schema)).toEqual({ validateSuccess: false, validateMessage: "整数部分不能超过 4 位" });

    // 旧实现会按指数大小 toFixed(0) 分配约 10 亿位字符串导致 OOM, 这里要求快速返回失败
    const hugeExponent = numberField({ max_digits: 20, precision: 0 });
    expect(() => validateField("1e999999999", hugeExponent)).not.toThrow();
    expect(validateField("1e999999999", hugeExponent).validateSuccess).toBe(false);
  });

  it("只接受十进制写法, 拒绝 0x/二进制/八进制/数字分隔符", () => {
    for (const value of ["0x10", "0X10", "0b101", "0o17", "1_000", "1,000", " 1", "1 ", "1.2.3"]) {
      expect(validateField(value, numberField())).toEqual({ validateSuccess: false, validateMessage: "不是有效数字" });
    }
  });

  it("保留合法的十进制与指数写法", () => {
    expect(validateField("1", numberField())).toEqual({ validateSuccess: true, validateValue: "1" });
    expect(validateField("+1", numberField())).toEqual({ validateSuccess: true, validateValue: "1" });
    expect(validateField("1.", numberField())).toEqual({ validateSuccess: true, validateValue: "1" });
    expect(validateField("007", numberField())).toEqual({ validateSuccess: true, validateValue: "7" });
    expect(validateField(".5", numberField({ precision: 1 }))).toEqual({ validateSuccess: true, validateValue: "0.5" });
    expect(validateField("1e3", numberField())).toEqual({ validateSuccess: true, validateValue: "1000" });
    expect(validateField("1.5e2", numberField())).toEqual({ validateSuccess: true, validateValue: "150" });
    expect(validateField("1e-3", numberField({ precision: 3 }))).toEqual({ validateSuccess: true, validateValue: "0.001" });
  });

  it("超出 min_value / max_value 时报错", () => {
    const schema = numberField({ min_value: 1, max_value: 10 });
    expect(validateField("0", schema).validateSuccess).toBe(false);
    expect(validateField("11", schema).validateSuccess).toBe(false);
    expect(validateField("5", schema).validateSuccess).toBe(true);
  });

  it("非数字文本报错", () => {
    expect(validateField("abc", numberField()).validateSuccess).toBe(false);
  });
});

describe("validateField 枚举与布尔", () => {
  it("布尔按配置的文案转换", () => {
    expect(validateField("是", booleanField())).toEqual({ validateSuccess: true, validateValue: true });
    expect(validateField("否", booleanField())).toEqual({ validateSuccess: true, validateValue: false });
    expect(validateField("true", booleanField()).validateSuccess).toBe(false);
  });

  it("单选把文案换成内部值", () => {
    expect(validateField("在售", singleChoiceField())).toEqual({ validateSuccess: true, validateValue: "ON_SALE" });
    expect(validateField("未知", singleChoiceField()).validateSuccess).toBe(false);
  });

  it("多选按分号拆分并逐项转换", () => {
    expect(validateField("线上;线下", multipleChoiceField())).toEqual({
      validateSuccess: true,
      validateValue: ["ONLINE", "OFFLINE"],
    });
    expect(validateField("线上；线下", multipleChoiceField())).toEqual({
      validateSuccess: true,
      validateValue: ["ONLINE", "OFFLINE"],
    });
    expect(validateField("线上;未知", multipleChoiceField()).validateSuccess).toBe(false);
  });
});

describe("validateField 日期与时间", () => {
  it("日期必须严格匹配 YYYY-MM-DD", () => {
    expect(validateField("2026-11-22", dateField())).toEqual({ validateSuccess: true, validateValue: "2026-11-22" });
    expect(validateField("2026-13-01", dateField()).validateSuccess).toBe(false);
    expect(validateField("2026/11/22", dateField()).validateSuccess).toBe(false);
  });

  it("日期忽略首尾空白", () => {
    expect(validateField(" 2026-11-22 ", dateField())).toEqual({ validateSuccess: true, validateValue: "2026-11-22" });
  });

  it("时间统一补零成 HH:mm", () => {
    expect(validateField("9:05", timeField())).toEqual({ validateSuccess: true, validateValue: "09:05" });
    expect(validateField("24:00", timeField()).validateSuccess).toBe(false);
  });

  it("时间忽略首尾空白", () => {
    expect(validateField(" 09:05 ", timeField())).toEqual({ validateSuccess: true, validateValue: "09:05" });
  });

  it("时间也接受带秒的格式并保留秒", () => {
    expect(validateField("09:05:30", timeField())).toEqual({ validateSuccess: true, validateValue: "09:05:30" });
  });

  it("时间带秒但秒为 0 时归一化成分钟", () => {
    expect(validateField("09:05:00", timeField())).toEqual({ validateSuccess: true, validateValue: "09:05" });
  });

  it("日期时间必须带 HH:mm", () => {
    expect(validateField("2026-11-22 09:05", dateTimeField())).toEqual({
      validateSuccess: true,
      validateValue: "2026-11-22 09:05",
    });
    expect(validateField("2026-11-22", dateTimeField()).validateSuccess).toBe(false);
  });

  it("日期时间允许 1 位小时并补零", () => {
    expect(validateField("2026-11-22 9:05", dateTimeField())).toEqual({
      validateSuccess: true,
      validateValue: "2026-11-22 09:05",
    });
    expect(validateField("2026-11-22 9:05:09", dateTimeField())).toEqual({
      validateSuccess: true,
      validateValue: "2026-11-22 09:05:09",
    });
  });

  it("日期时间忽略首尾空白", () => {
    expect(validateField(" 2026-11-22 09:05 ", dateTimeField())).toEqual({
      validateSuccess: true,
      validateValue: "2026-11-22 09:05",
    });
  });

  it("日期时间也接受带秒的格式并保留秒", () => {
    expect(validateField("2026-11-22 09:05:30", dateTimeField())).toEqual({
      validateSuccess: true,
      validateValue: "2026-11-22 09:05:30",
    });
  });

  it("带秒但秒为 0 时归一化成分钟", () => {
    expect(validateField("2026-11-22 09:05:00", dateTimeField())).toEqual({
      validateSuccess: true,
      validateValue: "2026-11-22 09:05",
    });
  });

  it("单字段校验器对非字符串输入安全返回失败, 不抛异常", () => {
    expect(validateDateField(null as unknown as string).validateSuccess).toBe(false);
    expect(validateTimeField(123 as unknown as string).validateSuccess).toBe(false);
    expect(validateDateTimeField(new Date(0) as unknown as string).validateSuccess).toBe(false);
  });
});

describe("validateField 默认值", () => {
  it("choice 默认值使用 option_map 的内部值", () => {
    expect(validateField(null, singleChoiceFieldWithDefault("ON_SALE"))).toEqual({
      validateSuccess: true,
      validateValue: "ON_SALE",
    });
    expect(validateField(null, multipleChoiceFieldWithDefault(["ONLINE", "OFFLINE"]))).toEqual({
      validateSuccess: true,
      validateValue: ["ONLINE", "OFFLINE"],
    });
  });

  it("非 choice 默认值按接口值返回", () => {
    const booleanWithDefault: BooleanFieldSchema = {
      ...booleanField(),
      property: { ...booleanField().property, default_value: false },
    };
    const dateWithDefault: DateFieldSchema = {
      ...dateField(),
      property: { ...dateField().property, default_value: "2026-01-01" },
    };

    expect(validateField(null, booleanWithDefault)).toEqual({ validateSuccess: true, validateValue: false });
    expect(validateField(null, numberField({ default_value: 0 }))).toEqual({ validateSuccess: true, validateValue: "0" });
    expect(
      validateField(null, numberField({ precision: 0, max_digits: 20, default_value: "9007199254740993" }))
    ).toEqual({ validateSuccess: true, validateValue: "9007199254740993" });
    expect(validateField(null, listField({ default_value: ["A"] }))).toEqual({
      validateSuccess: true,
      validateValue: ["A"],
    });
    expect(validateField(null, dateWithDefault)).toEqual({ validateSuccess: true, validateValue: "2026-01-01" });
  });

  it("required 字段有有效默认值时使用默认值", () => {
    expect(validateField(null, textField({ required: true, default_value: "默认名称" }))).toEqual({
      validateSuccess: true,
      validateValue: "默认名称",
    });
    expect(validateField(null, singleChoiceFieldWithDefault("ON_SALE", true))).toEqual({
      validateSuccess: true,
      validateValue: "ON_SALE",
    });
  });

  it("choice 默认值不是内部值时明确报错", () => {
    const result = validateField(null, singleChoiceFieldWithDefault("在售"));
    expect(result.validateSuccess).toBe(false);
    if (!result.validateSuccess) {
      expect(result.validateMessage).toContain("不是有效的选项内部值");
    }
  });

  it("空默认值也按配置提交, required 不再报错", () => {
    expect(validateField(null, textField({ required: true, default_value: "" }))).toEqual({
      validateSuccess: true,
      validateValue: "",
    });
    expect(validateField(null, listField({ required: true, default_value: [] }))).toEqual({
      validateSuccess: true,
      validateValue: [],
    });
    // 纯空白默认值也按配置值提交
    expect(validateField(null, textField({ required: true, default_value: "   " }))).toEqual({
      validateSuccess: true,
      validateValue: "   ",
    });
  });

  it("required 字段未配置默认值时才报不能为空", () => {
    expect(validateField(null, textField({ required: true }))).toEqual({
      validateSuccess: false,
      validateMessage: "不能为空",
    });
  });

  it("空默认值在 payload 中按配置值提交", () => {
    expect(
      validateImportValues({ name: "" }, [textField({ required: true, default_value: "" })], ["name"], "payload")
    ).toEqual({ values: { name: "" }, errors: {} });
    expect(
      validateImportValues(
        { barcodes: "" },
        [listField({ required: true, default_value: [] })],
        ["barcodes"],
        "payload"
      )
    ).toEqual({ values: { barcodes: [] }, errors: {} });
  });
});

describe("validateField 空值与分隔符", () => {
  it("required 文本传空字符串或纯空白也报不能为空", () => {
    expect(validateField("", textField({ required: true }))).toEqual({
      validateSuccess: false,
      validateMessage: "不能为空",
    });
    expect(validateField("   ", textField({ required: true }))).toEqual({
      validateSuccess: false,
      validateMessage: "不能为空",
    });
  });

  it("空字符串也会取默认值", () => {
    expect(validateField("", textField({ required: true, default_value: "默认名称" }))).toEqual({
      validateSuccess: true,
      validateValue: "默认名称",
    });
  });

  it("required 的 list / multiple 只有分隔符时报不能为空", () => {
    expect(validateField(";", listField({ required: true }))).toEqual({
      validateSuccess: false,
      validateMessage: "不能为空",
    });
    expect(validateField("；", listField({ required: true }))).toEqual({
      validateSuccess: false,
      validateMessage: "不能为空",
    });
    expect(validateField(";", requiredMultipleChoiceField())).toEqual({
      validateSuccess: false,
      validateMessage: "不能为空",
    });
  });

  it("只有分隔符时也会使用默认值", () => {
    expect(validateField(";", listField({ required: true, default_value: ["A"] }))).toEqual({
      validateSuccess: true,
      validateValue: ["A"],
    });
  });

  it("直接调用列表校验器时 required 同样生效", () => {
    expect(validateListField(";", listField({ required: true }))).toEqual({
      validateSuccess: false,
      validateMessage: "不能为空",
    });
    expect(validateMultipleChoiceField(";", requiredMultipleChoiceField())).toEqual({
      validateSuccess: false,
      validateMessage: "不能为空",
    });
  });

  it("choice 不认原型链上的键", () => {
    for (const value of ["toString", "constructor", "__proto__"]) {
      expect(validateField(value, singleChoiceField()).validateSuccess).toBe(false);
      expect(validateField(value, multipleChoiceField()).validateSuccess).toBe(false);
    }
  });
});

describe("validateField 列表", () => {
  it("按中英文分号拆分并去掉空白", () => {
    expect(validateField("A;B", listField())).toEqual({ validateSuccess: true, validateValue: ["A", "B"] });
    expect(validateField("A；B", listField())).toEqual({ validateSuccess: true, validateValue: ["A", "B"] });
  });

  it("超过列表长度上限时报错", () => {
    expect(validateField("A;B;C;D", listField()).validateSuccess).toBe(false);
  });

  it("单项文本超长时报错", () => {
    expect(validateField("123456789", listField()).validateSuccess).toBe(false);
  });
});
