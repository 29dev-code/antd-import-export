import { afterEach, describe, expect, it } from "vitest";

import type { ImportRow } from "../core/excel/importRow";
import type { FieldSchema } from "../core/schema";
import { enqueueImport, getTasksSnapshot, resetTasks } from "../core/task";
import { createTaskSlot } from "../core/task/slot";
import type { ImportRowResult } from "../core/types";

const fieldSchemas: FieldSchema[] = [
  { key: "name", title: "名称", type: "text", property: { required: false, max_length: 20 } },
];

function makeRows(): ImportRow[] {
  return [{ key: "0", rowNumber: 2, values: { name: "n0" }, errors: {} }];
}

/** 建一个一直挂起的导入任务, 模拟"任务还在跑"; settle 让在途批次返回, 结束这一轮 */
function enqueuePendingImport() {
  let resolveBatch: (results: ImportRowResult[]) => void = () => undefined;
  const taskId = enqueueImport({
    title: "测试导入",
    rows: makeRows(),
    fieldSchemas,
    includedKeys: ["name"],
    batchSize: 1,
    importRows: () =>
      new Promise<ImportRowResult[]>((resolve) => {
        resolveBatch = resolve;
      }),
  });

  return {
    taskId,
    settle: () => resolveBatch([{ success: true }]),
  };
}

function taskIds() {
  return getTasksSnapshot().map((task) => task.id);
}

describe("任务槽位", () => {
  afterEach(() => {
    resetTasks();
  });

  it("换 id 时释放旧任务, 只保留新任务", () => {
    const slot = createTaskSlot();
    const first = enqueuePendingImport();
    slot.hold(first.taskId);
    expect(slot.current).toBe(first.taskId);
    expect(taskIds()).toEqual([first.taskId]);

    const second = enqueuePendingImport();
    slot.hold(second.taskId);
    expect(slot.current).toBe(second.taskId);
    expect(taskIds()).toEqual([second.taskId]);

    first.settle();
    second.settle();
  });

  it("置空即释放当前任务", () => {
    const slot = createTaskSlot();
    const task = enqueuePendingImport();

    slot.hold(task.taskId);
    expect(taskIds()).toEqual([task.taskId]);

    slot.hold(undefined);
    expect(slot.current).toBeUndefined();
    expect(taskIds()).toEqual([]);

    task.settle();
  });

  it("重复 hold 同一个 id 不会释放任务", () => {
    const slot = createTaskSlot();
    const task = enqueuePendingImport();

    slot.hold(task.taskId);
    slot.hold(task.taskId);
    expect(taskIds()).toEqual([task.taskId]);

    task.settle();
  });

  it("dispose 可重复调用, 且只释放自己持有的任务", () => {
    const firstSlot = createTaskSlot();
    const secondSlot = createTaskSlot();
    const first = enqueuePendingImport();
    firstSlot.hold(first.taskId);

    const second = enqueuePendingImport();
    secondSlot.hold(second.taskId);
    expect(taskIds()).toEqual([first.taskId, second.taskId]);

    firstSlot.dispose();
    expect(firstSlot.current).toBeUndefined();
    expect(taskIds()).toEqual([second.taskId]);

    // 重复 dispose 不应该影响其他槽位持有的任务
    firstSlot.dispose();
    expect(taskIds()).toEqual([second.taskId]);

    first.settle();
    second.settle();
  });
});
