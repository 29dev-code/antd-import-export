import { afterEach, describe, expect, it, vi } from "vitest";

import { nextPaint } from "../core/excel/runtime";

describe("nextPaint", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("后台标签页 rAF 不触发时由定时器兜底", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", vi.fn());
    const promise = nextPaint();

    await vi.advanceTimersByTimeAsync(50);

    await expect(promise).resolves.toBeUndefined();
  });

  it("rAF 正常触发时继续执行", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    const promise = nextPaint();

    await vi.advanceTimersByTimeAsync(0);

    await expect(promise).resolves.toBeUndefined();
  });
});
