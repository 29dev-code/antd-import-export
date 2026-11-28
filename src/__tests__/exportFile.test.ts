import { describe, expect, it } from "vitest";

import { makeExportFileName } from "../core/excel/exportFile";

describe("makeExportFileName", () => {
  it("生成 标题_14 位本地时间戳 形式的文件名", () => {
    const name = makeExportFileName("供应商");
    const matched = /^供应商_(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(name);

    expect(matched).not.toBeNull();
    const [, year, month, day, hour, minute, second] = matched as RegExpExecArray;
    const timestamp = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
    // 允许跨秒边界, 只要生成的是当前时间附近的合法时间戳
    expect(Math.abs(timestamp.getTime() - Date.now())).toBeLessThan(5000);
  });
});
