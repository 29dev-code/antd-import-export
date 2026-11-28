import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import type {
  DateFieldSchema,
  DateTimeFieldSchema,
  FieldSchema,
  ListFieldSchema,
  NumberFieldSchema,
  SingleChoiceFieldSchema,
  TextFieldSchema,
  TimeFieldSchema,
} from "../core/schema";
import { parseWorksheet as parseWorksheetWithValueType } from "../core/excel/parseSheet";

const parseWorksheet = (worksheet: ExcelJS.Worksheet, fieldSchemas: FieldSchema[]) =>
  parseWorksheetWithValueType(worksheet, fieldSchemas, ExcelJS.ValueType);

const nameField: TextFieldSchema = {
  key: "name",
  title: "名称",
  type: "text",
  property: { required: true, max_length: 20, default_value: null },
};

const noteField: TextFieldSchema = {
  key: "note",
  title: "备注",
  type: "text",
  property: { required: false, max_length: 20, default_value: "无" },
};

const remarkField: TextFieldSchema = {
  key: "remark",
  title: "备注",
  type: "text",
  property: { required: false, max_length: 50, default_value: null },
};

const countField: NumberFieldSchema = {
  key: "count",
  title: "数量",
  type: "number",
  property: { required: false, precision: 2 },
};

const dateTimeField: DateTimeFieldSchema = {
  key: "create_time",
  title: "创建时间",
  type: "datetime",
  property: { required: false },
};

const dateField: DateFieldSchema = {
  key: "valid_date",
  title: "生效日期",
  type: "date",
  property: { required: false },
};

const timeField: TimeFieldSchema = {
  key: "check_time",
  title: "盘点时间",
  type: "time",
  property: { required: false },
};

const statusField: SingleChoiceFieldSchema = {
  key: "status",
  title: "状态",
  type: "single_choice",
  property: { required: false, option_map: { ON_SALE: "在售", OFF_SALE: "停售" }, default_value: "ON_SALE" },
};

const barcodeField: ListFieldSchema = {
  key: "barcodes",
  title: "条码",
  type: "list",
  property: { required: true, list_max_length: 3, text_max_length: 8 },
};

function buildWorksheet(rows: unknown[][]): ExcelJS.Worksheet {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Sheet");
  rows.forEach((row) => worksheet.addRow(row));
  return worksheet;
}

describe("parseWorksheet 表头", () => {
  it("缺必填列时整份文件不可导入", () => {
    const worksheet = buildWorksheet([["备注"], ["x"]]);
    const result = parseWorksheet(worksheet, [nameField, noteField]);

    expect(result.headerMessages).toEqual([]);
    expect(result.missingColumns).toEqual(["名称"]);
    expect(result.rows).toHaveLength(0);
  });

  it("列名按表头首行匹配, 填写要求写在同一个单元格里也能识别", () => {
    const worksheet = buildWorksheet([["名称\n\n必填"], ["张三"]]);
    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.headerMessages).toEqual([]);
    expect(result.includedKeys).toEqual(["name"]);
    expect(result.rows[0].values.name).toBe("张三");
  });

  it("未识别的列单独返回, 不进入提交数据", () => {
    const worksheet = buildWorksheet([["名称", "内部字段"], ["张三", "x"]]);
    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.includedKeys).toEqual(["name"]);
    expect(result.unknownColumns).toEqual([{ column: "B", title: "内部字段" }]);
    expect(result.rows[0].values).toEqual({ name: "张三" });
  });

  it("importable:false 的导出专用列不视为未知列", () => {
    const exportOnlyField: FieldSchema = {
      key: "internal",
      title: "内部字段",
      type: "text",
      importable: false,
      property: { required: false, max_length: 20 },
    };
    const worksheet = buildWorksheet([["名称", "内部字段\n(仅导出)"], ["张三", "x"]]);
    const result = parseWorksheet(worksheet, [nameField, exportOnlyField]);

    expect(result.unknownColumns).toEqual([]);
    expect(result.includedKeys).toEqual(["name"]);
    expect(result.rows[0].values).toEqual({ name: "张三" });
  });

  it("表头包含 (仅导出) 但没有匹配字段时仍按未知列处理", () => {
    const worksheet = buildWorksheet([["名称", "备注(仅导出说明)"], ["张三", "x"]]);
    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.unknownColumns).toEqual([{ column: "B", title: "备注(仅导出说明)" }]);
    expect(result.includedKeys).toEqual(["name"]);
  });
});

describe("parseWorksheet 数据行", () => {
  it("空单元格取该列默认值", () => {
    const worksheet = buildWorksheet([["名称", "备注"], ["张三", ""]]);
    const result = parseWorksheet(worksheet, [nameField, noteField]);

    expect(result.rows[0].values.note).toBe("无");
    expect(result.rows[0].errors).toEqual({});
  });

  it("choice 空单元格使用内部默认值, 预览里显示为选项文案", () => {
    const worksheet = buildWorksheet([["名称", "状态"], ["张三", ""]]);
    const result = parseWorksheet(worksheet, [nameField, statusField]);

    expect(result.rows[0].values.status).toBe("在售");
    expect(result.rows[0].errors).toEqual({});
  });

  it("required list 只有分隔符时记录不能为空", () => {
    const worksheet = buildWorksheet([["条码"], [";"]]);
    const result = parseWorksheet(worksheet, [barcodeField]);

    expect(result.rows[0].errors.barcodes).toBe("不能为空");
  });

  it("text 字段遇到日期单元格时记录错误, 不猜日期文本", () => {
    const worksheet = buildWorksheet([["备注"]]);
    worksheet.getCell("A2").value = new Date(Date.UTC(2026, 10, 22, 9, 5, 30));
    const result = parseWorksheet(worksheet, [remarkField]);

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].values.remark).toBe("");
    expect(result.rows[0].errors.remark).toContain("text 字段不支持日期/时间格式");
  });

  it("校验失败的行保留原始输入并记录错误", () => {
    const worksheet = buildWorksheet([["名称", "数量"], ["", "abc"]]);
    const result = parseWorksheet(worksheet, [nameField, countField]);

    expect(result.rows[0].errors.name).toBe("不能为空");
    expect(result.rows[0].errors.count).toBe("不是有效数字");
    expect(result.rows[0].values.name).toBe("");
    expect(result.rows[0].values.count).toBe("abc");
  });

  it("整行空白跳过, 只有表头时不产生数据行", () => {
    const worksheet = buildWorksheet([["名称"], ["张三"], ["", ""]]);
    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].values.name).toBe("张三");
  });

  it("行号保留 Excel 里的真实行号, 便于用户对照", () => {
    const worksheet = buildWorksheet([["名称"], ["张三"], ["李四"]]);
    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.rows.map((row) => row.rowNumber)).toEqual([2, 3]);
  });
});

describe("parseWorksheet 日期", () => {
  it("日期单元格统一成 YYYY-MM-DD", () => {
    const worksheet = buildWorksheet([["生效日期"]]);
    worksheet.getCell("A2").value = new Date(Date.UTC(2026, 10, 22));
    const result = parseWorksheet(worksheet, [dateField]);

    expect(result.rows[0].values.valid_date).toBe("2026-11-22");
    expect(result.rows[0].errors).toEqual({});
  });

  it("日期时间单元格的秒不会被丢掉", () => {
    const worksheet = buildWorksheet([["创建时间"]]);
    worksheet.getCell("A2").value = new Date(Date.UTC(2026, 10, 22, 9, 5, 30));
    const result = parseWorksheet(worksheet, [dateTimeField]);

    expect(result.rows[0].values.create_time).toBe("2026-11-22 09:05:30");
    expect(result.rows[0].errors).toEqual({});
  });

  it("日期时间单元格的个位数秒会补零, 不会被误判为格式错误", () => {
    for (const second of [1, 5, 9]) {
      const worksheet = buildWorksheet([["创建时间"]]);
      worksheet.getCell("A2").value = new Date(Date.UTC(2026, 10, 22, 9, 5, second));
      const result = parseWorksheet(worksheet, [dateTimeField]);

      expect(result.rows[0].values.create_time).toBe(`2026-11-22 09:05:0${second}`);
      expect(result.rows[0].errors).toEqual({});
    }
  });

  it("日期时间列的数字按序列号还原时个位数秒也补零", () => {
    const serial = (Date.UTC(2026, 10, 22, 9, 5, 5) - Date.UTC(1970, 0, 1)) / 86400000 + 25569;
    const worksheet = buildWorksheet([["创建时间"], [serial]]);
    const result = parseWorksheet(worksheet, [dateTimeField]);

    expect(result.rows[0].values.create_time).toBe("2026-11-22 09:05:05");
    expect(result.rows[0].errors).toEqual({});
  });

  it("日期列里的数字按 Excel 序列号还原", () => {
    const worksheet = buildWorksheet([["生效日期"], [25569]]);
    const result = parseWorksheet(worksheet, [dateField]);

    expect(result.rows[0].values.valid_date).toBe("1970-01-01");
  });
});

describe("parseWorksheet 时间", () => {
  it("时间单元格只取时分, 不带日期", () => {
    const worksheet = buildWorksheet([["盘点时间"]]);
    worksheet.getCell("A2").value = new Date(Date.UTC(2026, 10, 22, 9, 5, 0));
    const result = parseWorksheet(worksheet, [timeField]);

    expect(result.rows[0].values.check_time).toBe("09:05");
    expect(result.rows[0].errors).toEqual({});
  });

  it("时间单元格的秒不会被丢掉", () => {
    const worksheet = buildWorksheet([["盘点时间"]]);
    worksheet.getCell("A2").value = new Date(Date.UTC(2026, 10, 22, 9, 5, 30));
    const result = parseWorksheet(worksheet, [timeField]);

    expect(result.rows[0].values.check_time).toBe("09:05:30");
  });

  it("时间单元格的个位数秒会补零, 不会被误判为格式错误", () => {
    const worksheet = buildWorksheet([["盘点时间"]]);
    worksheet.getCell("A2").value = new Date(Date.UTC(2026, 10, 22, 9, 5, 5));
    const result = parseWorksheet(worksheet, [timeField]);

    expect(result.rows[0].values.check_time).toBe("09:05:05");
    expect(result.rows[0].errors).toEqual({});
  });
});

describe("parseWorksheet 公式", () => {
  it("公式没有缓存结果时给出可操作的提示", () => {
    const worksheet = buildWorksheet([["名称", "数量"], ["张三", null]]);
    worksheet.getCell("B2").value = { formula: "1+1" };
    const result = parseWorksheet(worksheet, [nameField, countField]);

    expect(result.formulaMessages).toHaveLength(1);
    expect(result.formulaMessages[0]).toContain("第 2 行");
    expect(result.formulaMessages[0]).toContain("数量");
  });

  it("公式有正常缓存结果时照常读取", () => {
    const worksheet = buildWorksheet([["名称", "数量"], ["张三", null]]);
    worksheet.getCell("B2").value = { formula: "1+1", result: 2 };
    const result = parseWorksheet(worksheet, [nameField, countField]);

    expect(result.rows[0].values.count).toBe("2");
    expect(result.rows[0].errors).toEqual({});
    expect(result.formulaMessages).toEqual([]);
  });

  it("公式缓存结果是个位数秒的 Date 时同样补零", () => {
    const worksheet = buildWorksheet([["创建时间"]]);
    worksheet.getCell("A2").value = { formula: "NOW()", result: new Date(Date.UTC(2026, 10, 22, 9, 5, 5)) };
    const result = parseWorksheet(worksheet, [dateTimeField]);

    expect(result.rows[0].values.create_time).toBe("2026-11-22 09:05:05");
    expect(result.rows[0].errors).toEqual({});
  });

  it("公式错误结果作为行级错误, 不导入 [object Object]", () => {
    const worksheet = buildWorksheet([["名称"]]);
    worksheet.getCell("A2").value = { formula: "1/0", result: { error: "#DIV/0!" } };
    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].values.name).toBe("");
    expect(result.rows[0].errors.name).toContain("#DIV/0!");
  });
});

describe("parseWorksheet 合并单元格", () => {
  it("数据区有合并单元格时整份拒绝, 提示具体范围而不是重复解析", () => {
    const worksheet = buildWorksheet([["名称", "数量"], ["张三", 1], [null, null], [null, null]]);
    worksheet.mergeCells("A2:A4");

    const result = parseWorksheet(worksheet, [nameField, countField]);

    expect(result.rows).toEqual([]);
    expect(result.headerMessages[0]).toContain("合并单元格");
    expect(result.headerMessages[0]).toContain("A2:A4");
    expect(result.headerMessages[0]).toContain("取消合并");
  });

  it("表头有合并单元格时同样拒绝, 不会重复匹配列", () => {
    const worksheet = buildWorksheet([["名称", "数量"], ["张三", 1]]);
    worksheet.mergeCells("A1:B1");

    const result = parseWorksheet(worksheet, [nameField, countField]);

    expect(result.rows).toEqual([]);
    expect(result.headerMessages[0]).toContain("A1:B1");
  });

  it("空主单元格的合并不会抛异常, 而是返回可读提示", () => {
    const worksheet = buildWorksheet([["名称", null, "数量"], ["张三", "x", 1]]);
    worksheet.mergeCells("B1:C1");

    expect(() => parseWorksheet(worksheet, [nameField, countField])).not.toThrow();
    const result = parseWorksheet(worksheet, [nameField, countField]);
    expect(result.rows).toEqual([]);
    expect(result.headerMessages[0]).toContain("合并单元格");
    expect(result.headerMessages[0]).toContain("B1:C1");
  });

  it("合并超过 3 处时提示总处数", () => {
    const worksheet = buildWorksheet([["名称"], ["a"], ["b"], ["c"], ["d"]]);
    worksheet.mergeCells("A2:A3");
    worksheet.mergeCells("B2:B3");
    worksheet.mergeCells("C2:C3");
    worksheet.mergeCells("D2:D3");

    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.headerMessages[0]).toContain("等 4 处");
  });

  it("从真实 xlsx 载入后仍能识别合并单元格", async () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet");
    worksheet.addRow(["名称"]);
    worksheet.addRow(["张三"]);
    worksheet.addRow([null]);
    worksheet.mergeCells("A2:A3");
    const buffer = await workbook.xlsx.writeBuffer();

    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(buffer);
    const result = parseWorksheet(reloaded.worksheets[0], [nameField]);

    expect(result.rows).toEqual([]);
    expect(result.headerMessages[0]).toContain("合并单元格");
    expect(result.headerMessages[0]).toContain("A2:A3");
  });
});

describe("parseWorksheet 重复表头", () => {
  it("同一列名出现多次时整份拒绝, 提示列名与列字母", () => {
    const worksheet = buildWorksheet([["名称", "名称"], ["第一列", "第二列"]]);

    const result = parseWorksheet(worksheet, [nameField, countField]);

    expect(result.rows).toEqual([]);
    expect(result.headerMessages[0]).toContain("表头重复");
    expect(result.headerMessages[0]).toContain("名称");
    expect(result.headerMessages[0]).toContain("A 列");
    expect(result.headerMessages[0]).toContain("B 列");
  });

  it("重复表头 + 后列为空时不会静默丢数据", () => {
    const worksheet = buildWorksheet([["名称", "名称", "数量"], ["张三", null, "1"]]);

    const result = parseWorksheet(worksheet, [nameField, countField]);

    expect(result.rows).toEqual([]);
    expect(result.headerMessages[0]).toContain("表头重复");
  });

  it("重复表头与缺少必填列会同时返回", () => {
    const requiredName = { ...nameField, property: { ...nameField.property, required: true } };
    const requiredCount = { ...countField, property: { ...countField.property, required: true } };
    const worksheet = buildWorksheet([["名称", "名称"], ["张三", "x"]]);

    const result = parseWorksheet(worksheet, [requiredName, requiredCount]);

    expect(result.headerMessages[0]).toContain("表头重复");
    expect(result.missingColumns).toContain("数量");
    expect(result.rows).toEqual([]);
  });

  it("未识别的列名重复时同样拒绝", () => {
    const worksheet = buildWorksheet([["名称", "备注", "备注"], ["张三", "a", "b"]]);

    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.rows).toEqual([]);
    expect(result.headerMessages[0]).toContain("备注");
    expect(result.headerMessages[0]).toContain("B 列");
    expect(result.headerMessages[0]).toContain("C 列");
  });

  it("空表头重复不算重复", () => {
    const worksheet = buildWorksheet([["名称", "", ""], ["张三", "a", "b"]]);

    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.headerMessages).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].values).toEqual({ name: "张三" });
  });

  it("超过 3 组重复时提示总组数", () => {
    const worksheet = buildWorksheet([["A", "A", "B", "B", "C", "C", "D", "D"]]);

    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.headerMessages[0]).toContain("等 4 组");
  });
});

describe("parseWorksheet 重复表头(边界)", () => {
  it("importable:false 的导出专用列重复时不算重复", () => {
    const exportOnlyField: FieldSchema = {
      key: "internal",
      title: "导出列",
      type: "text",
      importable: false,
      property: { required: false, max_length: 20 },
    };
    const worksheet = buildWorksheet([["名称", "导出列\n(仅导出)", "导出列\n(仅导出)"], ["张三", "a", "b"]]);

    const result = parseWorksheet(worksheet, [nameField, exportOnlyField]);

    expect(result.headerMessages).toEqual([]);
    expect(result.unknownColumns).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].values).toEqual({ name: "张三" });
  });

  it("恰好 3 组重复时不追加总组数", () => {
    const worksheet = buildWorksheet([["A", "A", "B", "B", "C", "C"]]);

    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.headerMessages[0]).toContain("表头重复");
    expect(result.headerMessages[0]).not.toContain("等");
  });
});

describe("parseWorksheet 重复表头(可导入列)", () => {
  it("命中可导入字段的列即使表头带 (仅导出) 文字仍参与重复判断", () => {
    const worksheet = buildWorksheet([["名称", "名称\n(仅导出)"], ["张三", "李四"]]);

    const result = parseWorksheet(worksheet, [nameField]);

    expect(result.rows).toEqual([]);
    expect(result.headerMessages[0]).toContain("表头重复");
  });
});
