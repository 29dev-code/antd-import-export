import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import type { FieldSchema } from "../core/schema";
import { buildImportPayload } from "../core/excel/importRow";
import { parseWorksheet } from "../core/excel/parseSheet";
import { writeExportSheet } from "../core/excel/worksheet";

const fieldSchemas: FieldSchema[] = [
  { key: "name", title: "名称", type: "text", property: { required: true, max_length: 20, default_value: null } },
  { key: "price", title: "价格", type: "number", property: { required: false, precision: 2, max_digits: 8 } },
  {
    key: "enabled",
    title: "启用",
    type: "boolean",
    property: { required: false, true_label: "是", false_label: "否" },
  },
  { key: "valid_date", title: "生效日期", type: "date", property: { required: false } },
  { key: "open_time", title: "营业时间", type: "time", property: { required: false } },
  { key: "create_time", title: "创建时间", type: "datetime", property: { required: false } },
  {
    key: "tags",
    title: "标签",
    type: "list",
    property: { required: false, list_max_length: 5, text_max_length: 10 },
  },
  {
    key: "status",
    title: "状态",
    type: "single_choice",
    property: { required: false, option_map: { ON_SALE: "在售", OFF_SALE: "停售" } },
  },
  {
    key: "channels",
    title: "渠道",
    type: "multiple_choice",
    property: { required: false, option_map: { ONLINE: "线上", OFFLINE: "线下" } },
  },
];

describe("导出再解析", () => {
  it("所有字段类型导出后重新导入, 值保持一致", async () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet");

    writeExportSheet(
      worksheet,
      [
        {
          name: "张三",
          price: "19.99",
          enabled: true,
          valid_date: "2026-11-22",
          open_time: "09:05:30",
          create_time: "2026-11-22 09:05:30",
          tags: ["A", "B"],
          status: "ON_SALE",
          channels: ["ONLINE", "OFFLINE"],
        },
      ],
      fieldSchemas
    );

    const buffer = await workbook.xlsx.writeBuffer();
    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(buffer);

    const result = parseWorksheet(reloaded.worksheets[0], fieldSchemas, ExcelJS.ValueType);

    expect(result.headerMessages).toEqual([]);
    expect(result.missingColumns).toEqual([]);
    expect(result.formulaMessages).toEqual([]);
    expect(result.unknownColumns).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].errors).toEqual({});
    expect(result.rows[0].values).toEqual({
      name: "张三",
      price: "19.99",
      enabled: "是",
      valid_date: "2026-11-22",
      open_time: "09:05:30",
      create_time: "2026-11-22 09:05:30",
      tags: "A;B",
      status: "在售",
      channels: ["线上", "线下"],
    });
  });

  it("Excel 原生时间单元格(个位数秒)能直接生成合法 payload", () => {
    const timeSchemas = fieldSchemas.filter((field) => field.key === "open_time" || field.key === "create_time");
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet");
    worksheet.addRow(["营业时间", "创建时间"]);
    worksheet.addRow(["占位", "占位"]);
    worksheet.getCell("A2").value = new Date(Date.UTC(2026, 10, 22, 9, 5, 5));
    worksheet.getCell("B2").value = new Date(Date.UTC(2026, 10, 22, 9, 5, 5));

    const result = parseWorksheet(worksheet, timeSchemas, ExcelJS.ValueType);
    const payload = buildImportPayload(result.rows[0], timeSchemas, result.includedKeys);

    expect(result.rows[0].errors).toEqual({});
    expect(payload).toEqual({ open_time: "09:05:05", create_time: "2026-11-22 09:05:05" });
  });
});
