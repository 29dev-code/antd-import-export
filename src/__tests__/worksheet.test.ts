import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import type { DateFieldSchema, DateTimeFieldSchema, NumberFieldSchema, TextFieldSchema, TimeFieldSchema } from "../core/schema";
import { writeExportSheet, writeImportTemplateSheet } from "../core/excel/worksheet";

const dateField: DateFieldSchema = {
  key: "valid_date",
  title: "生效日期",
  type: "date",
  property: { required: false },
};

const timeField: TimeFieldSchema = {
  key: "open_time",
  title: "营业时间",
  type: "time",
  property: { required: false },
};

const dateTimeField: DateTimeFieldSchema = {
  key: "create_time",
  title: "创建时间",
  type: "datetime",
  property: { required: false },
};

const amountField: NumberFieldSchema = {
  key: "amount",
  title: "金额",
  type: "number",
  property: { required: false, precision: 2 },
};

const orderField: NumberFieldSchema = {
  key: "order_no",
  title: "订单号",
  type: "number",
  property: { required: false, precision: 0, max_digits: 20 },
};

const nameField: TextFieldSchema = {
  key: "name",
  title: "名称",
  type: "text",
  property: { required: false, max_length: 100, default_value: null },
};

describe("writeExportSheet", () => {
  it("date 用固定格式导出, number 一律按文本导出并保留精度", () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet");

    writeExportSheet(
      worksheet,
      [{ valid_date: "2026-11-22T09:05:30", amount: 19.99, order_no: "123456789012345678" }],
      [dateField, amountField, orderField]
    );

    expect(worksheet.getCell("A2").value).toBe("2026-11-22");
    expect(worksheet.getCell("B2").value).toBe("19.99");
    expect(worksheet.getCell("C2").value).toBe("123456789012345678");
    expect(worksheet.getColumn(2).numFmt).toBe("@");
    expect(worksheet.getColumn(3).numFmt).toBe("@");
  });

  it("列宽只统计表头和前 200 行", () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet");
    const rows = Array.from({ length: 250 }, (_, index) => ({
      name: index === 249 ? "x".repeat(100) : "a",
    }));

    writeExportSheet(worksheet, rows, [nameField]);

    // 第 250 行的超长文本不参与列宽, 保持在最小宽度
    expect(worksheet.getColumn(1).width).toBe(20);
  });

  it("time / datetime 与导入规则一致: 补零, 秒为 0 时不带秒", () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet");

    writeExportSheet(
      worksheet,
      [
        { open_time: "09:05:05", create_time: "2026-11-22 09:05:05" },
        { open_time: "9:05", create_time: "2026-11-22 09:05:00" },
      ],
      [timeField, dateTimeField]
    );

    expect(worksheet.getCell("A2").value).toBe("09:05:05");
    expect(worksheet.getCell("B2").value).toBe("2026-11-22 09:05:05");
    expect(worksheet.getCell("A3").value).toBe("09:05");
    expect(worksheet.getCell("B3").value).toBe("2026-11-22 09:05");
  });

  it("无法识别的日期时间值原样导出, 不再写出 Invalid Date", () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet");

    writeExportSheet(worksheet, [{ create_time: "garbage", valid_date: "garbage" }], [dateTimeField, dateField]);

    expect(worksheet.getCell("A2").value).toBe("garbage");
    expect(worksheet.getCell("B2").value).toBe("garbage");
  });

  it("Date 与 ISO 字符串按字面墙钟导出, 不随浏览器时区变化", () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Sheet");

    writeExportSheet(
      worksheet,
      [
        { valid_date: "2026-11-22T23:30:00Z", create_time: "2026-11-22T09:05:05Z" },
        { valid_date: new Date(Date.UTC(2026, 10, 22)), create_time: new Date(Date.UTC(2026, 10, 22, 9, 5, 5)) },
      ],
      [dateField, dateTimeField]
    );

    expect(worksheet.getCell("A2").value).toBe("2026-11-22");
    expect(worksheet.getCell("B2").value).toBe("2026-11-22 09:05:05");
    expect(worksheet.getCell("A3").value).toBe("2026-11-22");
    expect(worksheet.getCell("B3").value).toBe("2026-11-22 09:05:05");
  });

  it("导入模板的 number 列也设为文本格式, 避免长数字录入时丢精度", () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("模板");
    writeImportTemplateSheet(worksheet, [orderField, nameField]);

    expect(worksheet.getColumn(1).numFmt).toBe("@");
    expect(worksheet.getColumn(2).numFmt).toBe("@");
  });

  it("导入模板展示 date/time/datetime 的规范默认值", () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("模板");
    writeImportTemplateSheet(worksheet, [
      { ...dateField, property: { required: false, default_value: "2026-01-01" } },
      { ...timeField, property: { required: false, default_value: "09:00" } },
      { ...dateTimeField, property: { required: false, default_value: "2026-01-01 09:00" } },
    ]);

    expect(worksheet.getRow(1).getCell(1).text).toContain("默认值: 2026-01-01");
    expect(worksheet.getRow(1).getCell(2).text).toContain("默认值: 09:00");
    expect(worksheet.getRow(1).getCell(3).text).toContain("默认值: 2026-01-01 09:00");
  });
});
