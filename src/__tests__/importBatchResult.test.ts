import { describe, expect, it } from "vitest";

import { parseImportBatchResult } from "../components/importBatchResult";

const fieldKeys = new Set(["name", "amount"]);

describe("parseImportBatchResult", () => {
  it("空对象表示该行成功", () => {
    expect(parseImportBatchResult({}, fieldKeys)).toEqual({ success: true });
  });

  it("字段定义里的键按字段级错误返回", () => {
    expect(parseImportBatchResult({ name: ["不能为空"] }, fieldKeys)).toEqual({
      success: false,
      fieldErrors: [{ name: "不能为空" }],
    });
  });

  it("字段定义之外的键按整行错误返回", () => {
    expect(parseImportBatchResult({ warehouse: ["不存在"] }, fieldKeys)).toEqual({
      success: false,
      message: "不存在",
    });
  });

  it("不再特殊处理 detail: 按整行错误展示文案", () => {
    expect(parseImportBatchResult({ detail: "名称已存在" }, fieldKeys)).toEqual({
      success: false,
      message: "名称已存在",
    });
  });

  it("字段级错误与未知键可以同时出现", () => {
    expect(parseImportBatchResult({ name: ["不能为空"], warehouse: ["不存在"] }, fieldKeys)).toEqual({
      success: false,
      message: "不存在",
      fieldErrors: [{ name: "不能为空" }],
    });
  });

  it("多个同字段错误逐条保留", () => {
    expect(parseImportBatchResult({ name: ["不能为空", "长度超限"] }, fieldKeys)).toEqual({
      success: false,
      fieldErrors: [{ name: "不能为空" }, { name: "长度超限" }],
    });
  });

  it("多个未知键分别按整行消息保留", () => {
    expect(parseImportBatchResult({ warehouse: ["不存在"], store: ["不存在"] }, fieldKeys)).toEqual({
      success: false,
      message: "不存在\n不存在",
    });
  });

  it("同一未知键的多个错误逐条保留", () => {
    expect(parseImportBatchResult({ warehouse: ["不存在", "已停用"] }, fieldKeys)).toEqual({
      success: false,
      message: "不存在\n已停用",
    });
  });
});
