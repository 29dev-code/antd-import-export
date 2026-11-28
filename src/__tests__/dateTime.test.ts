import { describe, expect, it } from "vitest";

import {
  excelSerialToDate,
  formatDateFromDate,
  formatDateParts,
  formatDateTimeFromDate,
  formatDateTimeParts,
  formatTimeFromDate,
  formatTimeParts,
  normalizeExportDate,
  normalizeExportDateTime,
  normalizeExportTime,
  parseDateText,
  parseDateTimeText,
  parseTimeText,
} from "../core/dateTime";

describe("parseDateText", () => {
  it("解析严格 YYYY-MM-DD 并校验真实日期", () => {
    expect(parseDateText("2026-11-22")).toEqual({ year: 2026, month: 11, day: 22 });
    expect(parseDateText("2024-02-29")).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseDateText("0001-01-01")).toEqual({ year: 1, month: 1, day: 1 });
    expect(parseDateText("9999-12-31")).toEqual({ year: 9999, month: 12, day: 31 });
  });

  it("拒绝格式不合法或日期不存在的输入", () => {
    expect(parseDateText("2026-1-1")).toBeNull();
    expect(parseDateText("2026/11/22")).toBeNull();
    expect(parseDateText("2026-13-01")).toBeNull();
    expect(parseDateText("2026-00-10")).toBeNull();
    expect(parseDateText("2026-02-29")).toBeNull();
    expect(parseDateText("2026-02-30")).toBeNull();
    expect(parseDateText("0000-01-01")).toBeNull();
    expect(parseDateText("")).toBeNull();
  });

  it("忽略首尾空白", () => {
    expect(parseDateText(" 2026-11-22 ")).toEqual({ year: 2026, month: 11, day: 22 });
  });
});

describe("parseTimeText", () => {
  it("解析时间并允许小时为 1 位, 缺秒按 0 处理", () => {
    expect(parseTimeText("09:05")).toEqual({ hour: 9, minute: 5, second: 0 });
    expect(parseTimeText("9:05")).toEqual({ hour: 9, minute: 5, second: 0 });
    expect(parseTimeText("0:00")).toEqual({ hour: 0, minute: 0, second: 0 });
    expect(parseTimeText("09:05:30")).toEqual({ hour: 9, minute: 5, second: 30 });
    expect(parseTimeText("23:59:59")).toEqual({ hour: 23, minute: 59, second: 59 });
    expect(parseTimeText(" 09:05 ")).toEqual({ hour: 9, minute: 5, second: 0 });
  });

  it("拒绝非法时间", () => {
    expect(parseTimeText("24:00")).toBeNull();
    expect(parseTimeText("09:60")).toBeNull();
    expect(parseTimeText("09:5")).toBeNull();
    expect(parseTimeText("12:00:0")).toBeNull();
    expect(parseTimeText("12:00:60")).toBeNull();
    expect(parseTimeText("")).toBeNull();
  });
});

describe("parseDateTimeText", () => {
  it("解析日期时间并允许小时为 1 位", () => {
    expect(parseDateTimeText("2026-11-22 09:05")).toEqual({
      date: { year: 2026, month: 11, day: 22 },
      time: { hour: 9, minute: 5, second: 0 },
    });
    expect(parseDateTimeText("2026-11-22 9:05")?.time).toEqual({ hour: 9, minute: 5, second: 0 });
    expect(parseDateTimeText("2026-11-22  09:05:30")?.time).toEqual({ hour: 9, minute: 5, second: 30 });
    expect(parseDateTimeText(" 2026-11-22 09:05 ")).not.toBeNull();
  });

  it("拒绝缺时间、格式错误或日期不存在的输入", () => {
    expect(parseDateTimeText("2026-11-22")).toBeNull();
    expect(parseDateTimeText("2026-11-22T09:05")).toBeNull();
    expect(parseDateTimeText("2026-02-30 09:00")).toBeNull();
    expect(parseDateTimeText("2026-11-22 24:00")).toBeNull();
    expect(parseDateTimeText("")).toBeNull();
  });
});

describe("非字符串输入", () => {
  it("解析函数安全返回 null, 不抛异常", () => {
    expect(parseDateText(null as unknown as string)).toBeNull();
    expect(parseDateText(123 as unknown as string)).toBeNull();
    expect(parseTimeText(null as unknown as string)).toBeNull();
    expect(parseTimeText(new Date(0) as unknown as string)).toBeNull();
    expect(parseDateTimeText(null as unknown as string)).toBeNull();
    expect(parseDateTimeText({} as unknown as string)).toBeNull();
  });
});

describe("格式化: 补零与秒为 0 去秒", () => {
  it("日期各部分补零", () => {
    expect(formatDateParts({ year: 2026, month: 11, day: 22 })).toBe("2026-11-22");
    expect(formatDateParts({ year: 1, month: 2, day: 3 })).toBe("0001-02-03");
  });

  it("秒为 0 时不带秒, 秒非 0 时补成两位", () => {
    expect(formatTimeParts({ hour: 9, minute: 5, second: 0 })).toBe("09:05");
    expect(formatTimeParts({ hour: 9, minute: 5, second: 1 })).toBe("09:05:01");
    expect(formatTimeParts({ hour: 9, minute: 5, second: 9 })).toBe("09:05:09");
    expect(formatTimeParts({ hour: 9, minute: 5, second: 10 })).toBe("09:05:10");
    expect(formatTimeParts({ hour: 9, minute: 5, second: 59 })).toBe("09:05:59");
    expect(formatTimeParts({ hour: 0, minute: 0, second: 0 })).toBe("00:00");
  });

  it("日期时间组合", () => {
    expect(formatDateTimeParts({ year: 2026, month: 11, day: 22 }, { hour: 9, minute: 5, second: 5 })).toBe(
      "2026-11-22 09:05:05"
    );
    expect(formatDateTimeParts({ year: 2026, month: 11, day: 22 }, { hour: 9, minute: 5, second: 0 })).toBe("2026-11-22 09:05");
  });
});

describe("ExcelJS Date(UTC) 转换", () => {
  it("秒为个位数时补零, 这是导入解析必须修复的场景", () => {
    expect(formatDateTimeFromDate(new Date(Date.UTC(2026, 10, 22, 9, 5, 5)))).toBe("2026-11-22 09:05:05");
    expect(formatDateTimeFromDate(new Date(Date.UTC(2026, 10, 22, 9, 5, 1)))).toBe("2026-11-22 09:05:01");
    expect(formatTimeFromDate(new Date(Date.UTC(2026, 10, 22, 9, 5, 9)))).toBe("09:05:09");
  });

  it("秒为 0 时不带秒, 日期不带时间", () => {
    expect(formatDateTimeFromDate(new Date(Date.UTC(2026, 10, 22, 9, 5, 0)))).toBe("2026-11-22 09:05");
    expect(formatDateTimeFromDate(new Date(Date.UTC(2026, 10, 22, 9, 5, 30)))).toBe("2026-11-22 09:05:30");
    expect(formatTimeFromDate(new Date(Date.UTC(2026, 10, 22, 9, 5, 0)))).toBe("09:05");
    expect(formatDateFromDate(new Date(Date.UTC(2026, 10, 22, 23, 30)))).toBe("2026-11-22");
  });

  it("Excel 序列号转换保持原有区间", () => {
    expect(formatDateFromDate(excelSerialToDate(25569) as Date)).toBe("1970-01-01");
    expect(excelSerialToDate(0.375)).toBeNull();
    expect(excelSerialToDate(Number.NaN)).toBeNull();
  });
});

describe("导出展示规范化", () => {
  it("date: 规范字符串与 ISO 都输出日期部分, Date 按 UTC", () => {
    expect(normalizeExportDate("2026-11-22")).toBe("2026-11-22");
    expect(normalizeExportDate("2026-11-22T09:05:30")).toBe("2026-11-22");
    expect(normalizeExportDate("2026-11-22T23:30:00Z")).toBe("2026-11-22");
    expect(normalizeExportDate(new Date(Date.UTC(2026, 10, 22, 23, 30)))).toBe("2026-11-22");
    expect(normalizeExportDate("garbage")).toBeNull();
    expect(normalizeExportDate(20261122)).toBeNull();
    expect(normalizeExportDate(new Date(Number.NaN))).toBeNull();
  });

  it("time: 规范字符串与 ISO 都输出时间部分, Date 按 UTC", () => {
    expect(normalizeExportTime("09:05")).toBe("09:05");
    expect(normalizeExportTime("9:05:05")).toBe("09:05:05");
    expect(normalizeExportTime("2026-11-22T09:05:05Z")).toBe("09:05:05");
    expect(normalizeExportTime(new Date(Date.UTC(2026, 10, 22, 9, 5, 5)))).toBe("09:05:05");
    expect(normalizeExportTime("garbage")).toBeNull();
    expect(normalizeExportTime(0.375)).toBeNull();
  });

  it("datetime: 规范字符串、ISO、纯日期与 Date", () => {
    expect(normalizeExportDateTime("2026-11-22 09:05")).toBe("2026-11-22 09:05");
    expect(normalizeExportDateTime("2026-11-22 9:05:05")).toBe("2026-11-22 09:05:05");
    expect(normalizeExportDateTime("2026-11-22T09:05:05Z")).toBe("2026-11-22 09:05:05");
    expect(normalizeExportDateTime("2026-11-22T09:05:05.123+08:00")).toBe("2026-11-22 09:05:05");
    // 非标准 ISO: 小数秒必须跟在秒后面, 否则原样输出
    expect(normalizeExportDateTime("2026-11-22T09:05.123Z")).toBeNull();
    expect(normalizeExportDate("2026-11-22T09:05.123Z")).toBeNull();
    expect(normalizeExportTime("2026-11-22T09:05.123Z")).toBeNull();
    expect(normalizeExportDateTime("2026-11-22")).toBe("2026-11-22 00:00");
    expect(normalizeExportDateTime(new Date(Date.UTC(2026, 10, 22, 9, 5, 5)))).toBe("2026-11-22 09:05:05");
    expect(normalizeExportDateTime("garbage")).toBeNull();
    expect(normalizeExportDateTime(new Date(Number.NaN))).toBeNull();
  });
});
