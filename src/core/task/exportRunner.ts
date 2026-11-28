import { buildExportBlob, saveWorkbook } from "../excel/runtime";
import { describeHttpFailure } from "../httpError";
import { appendSample } from "./stats";
import { addTask, controllers, exportRuntimes, findTask, makeTaskId, updateTask } from "./store";
import type { ExportRuntime, ExportTaskOptions, TaskItem } from "./types";

/**
 * 进入生成阶段后先等这么久再开始同步计算。
 * ExcelJS 生成文件会占满主线程, 不等的话浏览器来不及绘制"正在生成文件"和画满的进度条,
 * 用户看到的是上一帧, 状态像是瞬间跳过去的。
 * 这段等待本身也让该状态可见, 所以不再额外设置最短展示时长。
 */
const FINALIZING_PAINT_DELAY_MS = 300;

/** 等待一段时间, 让浏览器有机会绘制 */
function wait(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

async function executeExport(taskId: string, runtime: ExportRuntime, controller: AbortController) {
  const { options } = runtime;
  runtime.controller = controller;
  runtime.cancelRequested = false;

  try {
    // 游标分页: exportRows 必须按 id 递增(升序)返回, 用本页最后一条的 id 取下一页;
    // 下一页的 id 必须严格变大且相邻页不能重叠, 否则说明分页没有生效, 继续拉会死循环/重复导出
    while (true) {
      if (runtime.cancelRequested) {
        break;
      }

      const params = runtime.cursorId === undefined ? {} : { cursor_id: runtime.cursorId };
      const response = await options.exportRows(params);

      if (controller.signal.aborted) {
        throw new DOMException("任务已取消", "AbortError");
      }

      runtime.total = response.count;
      if (response.results.length === 0) {
        break;
      }

      // 游标依赖每页最后一条 id, 所以要求整页都是数字 id 且严格递增, 否则可能跳行/重复
      let pageFirstId: number | undefined;
      let pageLastId: number | undefined;
      for (const result of response.results) {
        const id = (result as { id?: unknown }).id;
        if (typeof id !== "number" || !Number.isFinite(id)) {
          throw new Error("导出数据缺少有效的 id");
        }
        if (pageLastId !== undefined && id <= pageLastId) {
          throw new Error("导出接口返回的 results 必须按 id 严格递增");
        }
        if (pageFirstId === undefined) {
          pageFirstId = id;
        }
        pageLastId = id;
      }
      const firstId = pageFirstId as number;
      const lastId = pageLastId as number;
      if (runtime.cursorId !== undefined) {
        // 先看最后一条: 覆盖"重复返回同一页/游标回退"并给出 cursor_id 排查提示
        if (lastId <= runtime.cursorId) {
          throw new Error("导出接口没有继续返回下一页数据（results 必须按 id 递增），已停止导出；请检查 cursor_id 分页是否生效");
        }
        // 再看第一条: 覆盖"相邻页部分重叠"(lastId 前进了但 firstId 没越过游标), 否则会重复导出
        if (firstId <= runtime.cursorId) {
          throw new Error("导出接口返回的分页数据有重叠（本页第一条 id 必须大于上一页 cursor_id），已停止导出");
        }
      }

      runtime.rows.push(...response.results);
      const processed = runtime.rows.length;
      updateTask(taskId, { total: runtime.total, processed, samples: appendSample(findTask(taskId)?.samples ?? [], processed) });
      runtime.cursorId = lastId;
    }

    if (runtime.cancelRequested) {
      updateTask(taskId, { status: "canceled", pausing: false, canceling: false, finalizing: false });
      return;
    }

    if (runtime.rows.length === 0) {
      throw new Error("没有可导出的数据");
    }

    // 生成文件在主线程执行; 该阶段取消请求会被忽略(cancelTask 直接返回), 任务最终完成
    updateTask(taskId, { finalizing: true });
    await wait(FINALIZING_PAINT_DELAY_MS);
    const blob = await buildExportBlob(runtime.rows, options.fieldSchemas, controller.signal);
    if (controller.signal.aborted) {
      throw new DOMException("任务已取消", "AbortError");
    }

    // 文件生成完、下载触发后再标记完成, 避免状态先完成但文件还没开始下载
    try {
      saveWorkbook(blob, options.fileName);
    } catch (error) {
      // 浏览器拦截自动下载时文件仍在任务里, 可在导出弹窗里重新下载
      console.error(`自动下载失败: ${error}`);
    }

    updateTask(taskId, {
      status: "completed",
      pausing: false,
      finalizing: false,
      canceling: false,
      // 分页过程中数据可能被增删, 完成时以实际导出行数为准, 保证进度 100%
      total: runtime.rows.length,
      processed: runtime.rows.length,
      blob,
    });
  } catch (error) {
    if (controller.signal.aborted) {
      updateTask(taskId, { status: "canceled", pausing: false, finalizing: false, canceling: false });
      return;
    }

    updateTask(taskId, {
      status: "failed",
      pausing: false,
      finalizing: false,
      canceling: false,
      errorMessage: exportErrorMessage(error),
    });
  } finally {
    runtime.controller = null;
    options.onFinished?.();
  }
}

/** 导出失败的提示: HTTP 错误按状态分类, 其他异常优先用自身 message */
function exportErrorMessage(error: unknown) {
  return describeHttpFailure(error, "导出", "导出失败") ?? (error instanceof Error && error.message ? error.message : "导出失败");
}

function startExportTask(taskId: string, runtime: ExportRuntime) {
  const controller = new AbortController();
  controllers.set(taskId, controller);
  void executeExport(taskId, runtime, controller).finally(() => {
    controllers.delete(taskId);
    // 导出任务结束后不再需要分页数据, 文件 Blob 保留在任务上供弹窗下载
    exportRuntimes.delete(taskId);
  });
}

export function enqueueExport(options: ExportTaskOptions) {
  const id = makeTaskId();
  const task: TaskItem = {
    id,
    type: "export",
    title: options.title,
    status: "running",
    total: 0,
    processed: 0,
    fileName: options.fileName,
    samples: [],
  };

  const runtime: ExportRuntime = {
    options,
    rows: [],
    total: 0,
    cancelRequested: false,
    controller: null,
  };
  exportRuntimes.set(id, runtime);
  addTask(task);
  startExportTask(id, runtime);
  return id;
}

function downloadExportFile(blob: Blob, fileName: string) {
  try {
    saveWorkbook(blob, fileName);
    return true;
  } catch (error) {
    console.error(`下载失败: ${error}`);
    return false;
  }
}

/** 重复下载已完成的导出文件 */
export function downloadTask(taskId: string) {
  const task = findTask(taskId);
  if (task?.type !== "export" || !task.blob || !task.fileName) {
    return false;
  }

  return downloadExportFile(task.blob, task.fileName);
}

