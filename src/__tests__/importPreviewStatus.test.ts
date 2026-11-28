import { describe, expect, it } from "vitest";

import { getRemainingTimeText, getTaskMeta } from "../components/importPreviewStatus";
import type { TaskItem } from "../core/task";

const runningTask: TaskItem = {
  id: "task-1",
  type: "import",
  title: "测试导入",
  status: "running",
  total: 10,
  processed: 2,
  samples: [],
};

describe("导入任务状态展示", () => {
  it("等待在途批次时显示正在暂停, 且取消优先", () => {
    expect(getTaskMeta(runningTask)).toEqual({ label: "进行中", color: "processing" });
    expect(getTaskMeta({ ...runningTask, pausing: true })).toEqual({ label: "正在暂停", color: "warning" });
    expect(getTaskMeta({ ...runningTask, pausing: true, canceling: true })).toEqual({
      label: "正在取消",
      color: "warning",
    });
    expect(getRemainingTimeText({ ...runningTask, pausing: true }, 30)).toBe("正在暂停...");
  });
});
