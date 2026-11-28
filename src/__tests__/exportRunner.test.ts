import { afterEach, describe, expect, it, vi } from "vitest";

import type { FieldSchema } from "../core/schema";
import type { TaskItem } from "../core/task";
import { enqueueExport, getTasksSnapshot, resetTasks, subscribeTasks } from "../core/task";

// 成功路径需要 ExcelJS 生成文件, 单测里替换掉, 只验证分页与任务状态
const runtimeMock = vi.hoisted(() => ({
  buildExportBlob: vi.fn(async () => new Blob(["x"])),
  saveWorkbook: vi.fn(),
}));

vi.mock("../core/excel/runtime", () => runtimeMock);

const fieldSchemas: FieldSchema[] = [
  { key: "name", title: "名称", type: "text", property: { required: false, max_length: 20 } },
];

function waitForStatus(taskId: string, status: TaskItem["status"], timeoutMs = 3000): Promise<TaskItem> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      unsubscribe();
      reject(new Error(`等待任务状态 ${status} 超时`));
    }, timeoutMs);
    const check = () => {
      const task = getTasksSnapshot().find((item) => item.id === taskId);
      if (task?.status === status) {
        clearTimeout(timer);
        unsubscribe();
        resolve(task);
      }
    };
    const unsubscribe = subscribeTasks(check);
    check();
  });
}

describe("导出任务", () => {
  afterEach(() => {
    resetTasks();
    vi.clearAllMocks();
  });

  it("导出接口重复返回同一页时停止并报错", async () => {
    let calls = 0;
    const page = { count: 2, results: [{ id: 1 }, { id: 2 }] };
    const onFinished = vi.fn();
    const taskId = enqueueExport({
      title: "测试导出",
      fileName: "test",
      fieldSchemas,
      onFinished,
      exportRows: async () => {
        calls += 1;
        return page;
      },
    });

    const task = await waitForStatus(taskId, "failed");

    expect(calls).toBe(2);
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(task.errorMessage).toContain("没有继续返回下一页数据");
    expect(task.errorMessage).toContain("cursor_id");
    expect(task.errorMessage).toContain("results 必须按 id 递增");
    expect(task.processed).toBe(2);
  });

  it("按 id 递增分页时成功导出全部数据", async () => {
    const pages = [
      { count: 3, results: [{ id: 1 }, { id: 2 }] },
      { count: 3, results: [{ id: 3 }] },
      { count: 3, results: [] },
    ];
    const paramsSeen: Record<string, unknown>[] = [];
    const onFinished = vi.fn();
    let callIndex = 0;
    const taskId = enqueueExport({
      title: "测试导出",
      fileName: "test",
      fieldSchemas,
      onFinished,
      exportRows: async (params) => {
        paramsSeen.push(params);
        return pages[callIndex++];
      },
    });

    const task = await waitForStatus(taskId, "completed");

    expect(paramsSeen).toEqual([{}, { cursor_id: 2 }, { cursor_id: 3 }]);
    expect(task.processed).toBe(3);
    expect(task.total).toBe(3);
    expect(task.blob).toBeTruthy();
    expect(runtimeMock.buildExportBlob).toHaveBeenCalledTimes(1);
    expect(runtimeMock.saveWorkbook).toHaveBeenCalledTimes(1);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it("页内 id 不是严格递增时停止并报错", async () => {
    const taskId = enqueueExport({
      title: "测试导出",
      fileName: "test",
      fieldSchemas,
      exportRows: async () => ({ count: 3, results: [{ id: 1 }, { id: 3 }, { id: 2 }] }),
    });

    const task = await waitForStatus(taskId, "failed");

    expect(task.errorMessage).toContain("严格递增");
  });

  it("行缺少有效 id 时停止并报错", async () => {
    const taskId = enqueueExport({
      title: "测试导出",
      fileName: "test",
      fieldSchemas,
      exportRows: async () => ({ count: 2, results: [{ id: 1 }, { name: "x" }] }),
    });

    const task = await waitForStatus(taskId, "failed");

    expect(task.errorMessage).toContain("导出数据缺少有效的 id");
  });

  it("首页为空时失败并提示没有可导出的数据", async () => {
    const taskId = enqueueExport({
      title: "测试导出",
      fileName: "test",
      fieldSchemas,
      exportRows: async () => ({ count: 0, results: [] }),
    });

    const task = await waitForStatus(taskId, "failed");

    expect(task.errorMessage).toContain("没有可导出的数据");
  });

  it("id 不是有限数字时停止并报错", async () => {
    const taskId = enqueueExport({
      title: "测试导出",
      fileName: "test",
      fieldSchemas,
      exportRows: async () => ({ count: 2, results: [{ id: 1 }, { id: Number.NaN }] }),
    });

    const task = await waitForStatus(taskId, "failed");

    expect(task.errorMessage).toContain("缺少有效的 id");
    expect(task.processed).toBe(0);
    expect(runtimeMock.buildExportBlob).not.toHaveBeenCalled();
  });

  it("跨页数据重叠时停止并报错", async () => {
    let calls = 0;
    const taskId = enqueueExport({
      title: "测试导出",
      fileName: "test",
      fieldSchemas,
      exportRows: async () => {
        calls += 1;
        return calls === 1 ? { count: 4, results: [{ id: 1 }, { id: 2 }, { id: 3 }] } : { count: 4, results: [{ id: 3 }, { id: 4 }] };
      },
    });

    const task = await waitForStatus(taskId, "failed");

    expect(calls).toBe(2);
    expect(task.errorMessage).toContain("分页数据有重叠");
    expect(task.processed).toBe(3);
    expect(runtimeMock.buildExportBlob).not.toHaveBeenCalled();
    expect(runtimeMock.saveWorkbook).not.toHaveBeenCalled();
  });

  it("按 id 倒序返回(旧契约)时会停止并报错", async () => {
    let calls = 0;
    const taskId = enqueueExport({
      title: "测试导出",
      fileName: "test",
      fieldSchemas,
      exportRows: async () => {
        calls += 1;
        // 单页内升序, 但下一页游标回退(旧版倒序契约的行为)
        return calls === 1 ? { count: 2, results: [{ id: 1 }, { id: 5 }] } : { count: 2, results: [{ id: 2 }] };
      },
    });

    const task = await waitForStatus(taskId, "failed");

    expect(calls).toBe(2);
    expect(task.errorMessage).toContain("results 必须按 id 递增");
  });
});
