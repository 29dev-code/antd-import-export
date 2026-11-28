import { afterEach, describe, expect, it } from "vitest";

import type { ImportRow } from "../core/excel/importRow";
import type { FieldSchema } from "../core/schema";
import type { TaskItem } from "../core/task";
import {
  ImportPauseError,
  cancelTask,
  continueTask,
  deleteImportRows,
  enqueueImport,
  getTasksSnapshot,
  pauseTask,
  resetTasks,
  setImportRowValidation,
  subscribeTasks,
} from "../core/task";
import type { ImportRowResult } from "../core/types";

const fieldSchemas: FieldSchema[] = [
  { key: "name", title: "名称", type: "text", property: { required: false, max_length: 20 } },
];

function makeRows(count: number): ImportRow[] {
  return Array.from({ length: count }, (_, index) => ({
    key: String(index),
    rowNumber: index + 2,
    values: { name: `n${index}` },
    errors: {},
  }));
}

/** 等到任务进入指定状态; 订阅后再补一次检查, 避免错过已经发生的状态 */
function waitForStatus(taskId: string, status: TaskItem["status"]): Promise<TaskItem> {
  return new Promise((resolve) => {
    const check = () => {
      const task = getTasksSnapshot().find((item) => item.id === taskId);
      if (task?.status === status) {
        unsubscribe();
        resolve(task);
      }
    };
    const unsubscribe = subscribeTasks(check);
    check();
  });
}

/** 让出到定时器阶段, 保证 runner 的 catch/finally 已经执行 */
function nextMacrotask() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe("导入任务暂停", () => {
  afterEach(() => {
    resetTasks();
  });

  it("ImportPauseError 不丢弃其他在途批次的成功结果, 继续导入也不会重复提交", async () => {
    const calls: string[] = [];
    let rejectPausedBatch: (error: unknown) => void = () => undefined;
    const inFlightResolvers: Array<(results: ImportRowResult[]) => void> = [];
    let startedBatchCount = 0;
    let notifyAllStarted: () => void = () => undefined;
    const allStarted = new Promise<void>((resolve) => {
      notifyAllStarted = resolve;
    });
    let secondPhase = false;

    const taskId = enqueueImport({
      title: "测试导入",
      rows: makeRows(4),
      fieldSchemas,
      includedKeys: ["name"],
      batchSize: 1,
      importRows: (rows) => {
        const rowKey = rows[0].key;
        calls.push(rowKey);

        if (secondPhase) {
          return Promise.resolve<ImportRowResult[]>([{ success: true }]);
        }

        startedBatchCount += 1;
        if (startedBatchCount === 3) {
          notifyAllStarted();
        }

        // 第一轮: row0 走暂停错误, row1/row2 在途成功, row3 保持 queued
        if (rowKey === "0") {
          return new Promise<ImportRowResult[]>((_resolve, reject) => {
            rejectPausedBatch = reject;
          });
        }
        return new Promise<ImportRowResult[]>((resolve) => {
          inFlightResolvers.push(resolve);
        });
      },
    });

    // 内部固定并发 3: row0/row1/row2 三个批次已发出
    await allStarted;
    rejectPausedBatch(new ImportPauseError("接口异常"));
    await nextMacrotask();
    // 异常触发暂停后, 在途批次返回前任务仍是 running, 但已经进入"正在暂停"状态
    const pausingTask = getTasksSnapshot().find((item) => item.id === taskId);
    expect(pausingTask?.status).toBe("running");
    expect(pausingTask?.pausing).toBe(true);
    // 旧实现此时已经 abort, 这些成功结果会被丢弃并重新排队
    inFlightResolvers.forEach((resolve) => resolve([{ success: true }]));

    const pausedTask = await waitForStatus(taskId, "paused");

    expect(pausedTask.pausing).toBeFalsy();
    expect(pausedTask.rowStates?.[0]?.status).toBe("failed");
    expect(pausedTask.rowStates?.[1]?.status).toBe("completed");
    expect(pausedTask.rowStates?.[2]?.status).toBe("completed");
    expect(pausedTask.rowStates?.[3]?.status).toBe("queued");
    expect(pausedTask.successCount).toBe(2);
    expect(pausedTask.failureCount).toBe(1);
    expect(pausedTask.pauseReason).toBe("batch-exception");
    expect(calls.slice(0, 3).sort()).toEqual(["0", "1", "2"]);

    secondPhase = true;
    continueTask(taskId);
    const completedTask = await waitForStatus(taskId, "completed");

    expect(completedTask.successCount).toBe(4);
    expect(completedTask.failureCount).toBe(0);
    expect(completedTask.rowStates?.every((rowState) => rowState.status === "completed")).toBe(true);
    // row1/row2 已经导入成功, 继续任务时只补 row0/row3, 不能再次提交
    expect(calls.filter((rowKey) => rowKey === "1")).toHaveLength(1);
    expect(calls.filter((rowKey) => rowKey === "2")).toHaveLength(1);
    expect(calls.slice(3).sort()).toEqual(["0", "3"]);
  });

  it("批次异常暂停时任务级提示带上异常原因", async () => {
    const taskId = enqueueImport({
      title: "导入异常",
      rows: makeRows(2),
      fieldSchemas,
      includedKeys: ["name"],
      batchSize: 2,
      importRows: async () => {
        throw new Error("请求超时");
      },
    });

    const pausedTask = await waitForStatus(taskId, "paused");

    expect(pausedTask.errorMessage).toContain("导入异常：请求超时");
    expect(pausedTask.errorMessage).toContain("失败 2 条");
    expect(pausedTask.pauseReason).toBe("batch-exception");
    expect(pausedTask.rowStates?.[0]?.message).toContain("请求超时");
  });

  it("用户暂停时等待在途批次返回, 期间保持 pausing", async () => {
    const calls: string[] = [];
    const resolvers: Array<(results: ImportRowResult[]) => void> = [];
    let startedBatchCount = 0;
    let notifyAllStarted: () => void = () => undefined;
    const allStarted = new Promise<void>((resolve) => {
      notifyAllStarted = resolve;
    });
    let secondPhase = false;

    const taskId = enqueueImport({
      title: "测试暂停",
      rows: makeRows(4),
      fieldSchemas,
      includedKeys: ["name"],
      batchSize: 1,
      importRows: (rows) => {
        calls.push(rows[0].key);
        if (secondPhase) {
          return Promise.resolve<ImportRowResult[]>([{ success: true }]);
        }

        startedBatchCount += 1;
        if (startedBatchCount === 3) {
          notifyAllStarted();
        }
        return new Promise<ImportRowResult[]>((resolve) => {
          resolvers.push(resolve);
        });
      },
    });

    await allStarted;
    pauseTask(taskId);

    // 已经发出的三个批次继续等待结果, 期间任务仍是 running + pausing
    const pausingTask = getTasksSnapshot().find((item) => item.id === taskId);
    expect(pausingTask?.status).toBe("running");
    expect(pausingTask?.pausing).toBe(true);

    resolvers.forEach((resolve) => resolve([{ success: true }]));
    const pausedTask = await waitForStatus(taskId, "paused");

    expect(pausedTask.pausing).toBeFalsy();
    expect(pausedTask.rowStates?.[0]?.status).toBe("completed");
    expect(pausedTask.rowStates?.[1]?.status).toBe("completed");
    expect(pausedTask.rowStates?.[2]?.status).toBe("completed");
    expect(pausedTask.rowStates?.[3]?.status).toBe("queued");
    expect(pausedTask.successCount).toBe(3);
    expect(pausedTask.pauseReason).toBe("user-pause");

    secondPhase = true;
    continueTask(taskId);
    const completedTask = await waitForStatus(taskId, "completed");

    expect(completedTask.successCount).toBe(4);
    expect(calls.slice(0, 3).sort()).toEqual(["0", "1", "2"]);
    expect(calls.slice(3).sort()).toEqual(["3"]);
  });

  it("普通行级失败不出现导入异常前缀, 取消暂停任务后清空任务级提示", async () => {
    const taskId = enqueueImport({
      title: "行级失败",
      rows: makeRows(1),
      fieldSchemas,
      includedKeys: ["name"],
      batchSize: 1,
      importRows: async () => [{ success: false, message: "名称已存在" }],
    });

    const pausedTask = await waitForStatus(taskId, "paused");
    expect(pausedTask.errorMessage).toContain("失败 1 条");
    expect(pausedTask.errorMessage).not.toContain("导入异常");
    expect(pausedTask.pauseReason).toBe("failures");

    cancelTask(taskId);
    const canceledTask = getTasksSnapshot().find((item) => item.id === taskId);
    expect(canceledTask?.status).toBe("canceled");
    expect(canceledTask?.errorMessage).toBeUndefined();
  });

  it("任务快照不可变: 后续行状态更新不会修改旧快照", async () => {
    const taskId = enqueueImport({
      title: "快照不可变",
      rows: makeRows(1),
      fieldSchemas,
      includedKeys: ["name"],
      batchSize: 1,
      importRows: async () => [{ success: false, message: "名称已存在" }],
    });

    await waitForStatus(taskId, "paused");
    const oldSnapshot = getTasksSnapshot().find((item) => item.id === taskId);
    expect(oldSnapshot?.rowStates?.[0]?.validationErrors).toBeUndefined();

    setImportRowValidation(taskId, 0, { name: "不能为空" });

    // 旧快照保持原样, 新任务快照才包含更新后的行状态
    expect(oldSnapshot?.rowStates?.[0]?.validationErrors).toBeUndefined();
    const currentTask = getTasksSnapshot().find((item) => item.id === taskId);
    expect(currentTask?.rowStates?.[0]?.validationErrors).toEqual({ name: "不能为空" });
  });

  it("暂停时可以删除失败行, 继续导入不会再提交", async () => {
    const calls: string[] = [];
    const taskId = enqueueImport({
      title: "删除失败行",
      rows: makeRows(3),
      fieldSchemas,
      includedKeys: ["name"],
      batchSize: 1,
      importRows: async (rows) => {
        const rowKey = rows[0].key;
        calls.push(rowKey);
        return rowKey === "0" ? [{ success: false, message: "名称已存在" }] : [{ success: true }];
      },
    });

    const pausedTask = await waitForStatus(taskId, "paused");
    expect(pausedTask.rowStates?.[0]?.status).toBe("failed");
    expect(pausedTask.rowStates?.[1]?.status).toBe("completed");
    expect(pausedTask.rowStates?.[2]?.status).toBe("completed");
    expect(pausedTask.failureCount).toBe(1);

    deleteImportRows(taskId, [0]);
    const afterDelete = getTasksSnapshot().find((item) => item.id === taskId);
    expect(afterDelete?.rowStates?.[0]?.status).toBe("deleted");
    expect(afterDelete?.failureCount).toBe(0);
    expect(afterDelete?.failures).toEqual([]);
    expect(afterDelete?.total).toBe(2);

    continueTask(taskId);
    const completedTask = await waitForStatus(taskId, "completed");
    expect(completedTask.successCount).toBe(2);
    // 3 行并发提交, 删除 row0 后继续不会再提交它
    expect(calls).toHaveLength(3);
    expect([...calls].sort()).toEqual(["0", "1", "2"]);
  });
});
