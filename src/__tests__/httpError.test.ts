import { describe, expect, it } from "vitest";

import { classifyHttpFailure, describeHttpFailure, httpResponseData, httpStatusOf, isHttpError } from "../core/httpError";

describe("classifyHttpFailure", () => {
  it("识别 axios 形状的状态码", () => {
    expect(classifyHttpFailure({ isAxiosError: true, response: { status: 401 } })).toBe("unauthorized");
    expect(classifyHttpFailure({ response: { status: 403 } })).toBe("forbidden");
    expect(classifyHttpFailure({ response: { status: 500 } })).toBe("server");
  });

  it("没有 response 的请求错误算网络异常", () => {
    expect(classifyHttpFailure({ isAxiosError: true })).toBe("network");
  });

  it("识别自定义错误上的 status / statusCode", () => {
    expect(classifyHttpFailure({ status: 422 })).toBe("unknown");
    expect(classifyHttpFailure({ statusCode: 400 })).toBe("badRequest");
  });

  it("普通异常返回 undefined, 由调用方按非 HTTP 错误处理", () => {
    expect(classifyHttpFailure(new Error("boom"))).toBeUndefined();
    expect(classifyHttpFailure("boom")).toBeUndefined();
    expect(classifyHttpFailure(null)).toBeUndefined();
  });
});

describe("httpStatusOf / httpResponseData", () => {
  it("优先取 response 上的状态码与响应体", () => {
    expect(httpStatusOf({ response: { status: 404 }, status: 500 })).toBe(404);
    expect(httpResponseData({ response: { data: { detail: "x" } }, data: "y" })).toEqual({ detail: "x" });
  });

  it("没有 response 时退回自定义字段", () => {
    expect(httpStatusOf({ statusCode: 418 })).toBe(418);
    expect(httpResponseData({ data: "y" })).toBe("y");
  });
});

describe("isHttpError", () => {
  it("对象上没有可识别字段时返回 false", () => {
    expect(isHttpError({})).toBe(false);
    expect(isHttpError(42)).toBe(false);
  });
});

describe("describeHttpFailure", () => {
  it("按方向拼出可读文案", () => {
    expect(describeHttpFailure({ response: { status: 401 } }, "导入", "任务已暂停")).toBe("登录已过期, 任务已暂停");
    expect(describeHttpFailure({ response: { status: 403 } }, "导出", "导出失败")).toBe("没有导出权限, 导出失败");
    expect(describeHttpFailure({ status: 404 }, "导入", "任务已暂停")).toBe("导入接口不存在, 任务已暂停");
    expect(describeHttpFailure({ status: 500 }, "导出", "导出失败")).toBe("服务器错误, 导出失败");
  });

  it("非 HTTP 错误返回 undefined, 由调用方兜底", () => {
    expect(describeHttpFailure(new Error("boom"), "导入", "任务已暂停")).toBeUndefined();
  });

  it("未知状态码只给方向性的兜底文案", () => {
    expect(describeHttpFailure({ response: { status: 418 } }, "导入", "任务已暂停")).toBe("导入失败");
  });
});
