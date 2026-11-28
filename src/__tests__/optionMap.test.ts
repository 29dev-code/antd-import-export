import { describe, expect, it } from "vitest";

import { optionLabelOf, optionLabels, optionValueOf } from "../core/schema/optionMap";

const optionMap = { ON_SALE: "在售", OFF_SALE: "停售" };

describe("option_map 方向", () => {
  it("内部值查展示文案", () => {
    expect(optionLabelOf(optionMap, "ON_SALE")).toBe("在售");
    expect(optionLabelOf(optionMap, "UNKNOWN")).toBeUndefined();
    expect(optionLabelOf(optionMap, 123)).toBeUndefined();
  });

  it("展示文案查内部值", () => {
    expect(optionValueOf(optionMap, "在售")).toBe("ON_SALE");
    expect(optionValueOf(optionMap, "ON_SALE")).toBeUndefined();
  });

  it("展示文案列表按对象属性顺序", () => {
    expect(optionLabels(optionMap)).toEqual(["在售", "停售"]);
    // 整数形 key 会被 JS 按数值升序排列, 顺序以对象属性为准
    expect(optionLabels({ "2": "女", "1": "男" })).toEqual(["男", "女"]);
  });

  it("文案重复时取对象属性顺序里的第一个", () => {
    const duplicated = { ON_SALE: "在售", OFF_SALE: "在售" };
    expect(optionValueOf(duplicated, "在售")).toBe("ON_SALE");
    expect(optionLabels(duplicated)).toEqual(["在售", "在售"]);
  });

  it("空 key/空文案的查找语义", () => {
    const withEmpty = { "": "空", UNKNOWN: "" };
    expect(optionLabelOf(withEmpty, "")).toBe("空");
    expect(optionValueOf(withEmpty, "空")).toBe("");
    expect(optionValueOf(withEmpty, "")).toBe("UNKNOWN");
  });
});
