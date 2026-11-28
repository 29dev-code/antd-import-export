import { clearImportFlush, clearImportFlushTimer } from "./importRunner";
import {
  controllers,
  exportRuntimes,
  findTask,
  importRuntimes,
  removeTask,
  resetStore,
  updateTask,
} from "./store";

export type { ExportTaskOptions, ImportRowStatus, ImportTaskOptions, TaskItem, TaskStatus } from "./types";
export { ImportPauseError } from "./types";

export { getTasksSnapshot, subscribeTasks } from "./store";
export { downloadTask, enqueueExport } from "./exportRunner";
export {
  continueTask,
  deleteImportRows,
  enqueueImport,
  pauseTask,
  setImportRowValidation,
  updateImportRowData,
} from "./importRunner";
export {
  formatTaskPercent,
  formatTaskRemainingSeconds,
  getTaskDisplayPercent,
  getTaskRemainingSeconds,
  getTaskCompletedCount,
} from "./stats";

/** 取消: 停止任务但保留任务和预览, 由用户关闭/清除 */
export function cancelTask(taskId: string) {
  const task = findTask(taskId);
  if (!task) {
    return;
  }

  if (task.status === "paused") {
    const rowStates = (task.rowStates ?? []).map((rowState) =>
      rowState.status === "queued" || rowState.status === "running" ? { status: "canceled" as const } : rowState
    );
    updateTask(taskId, { status: "canceled", pausing: false, canceling: false, rowStates, errorMessage: undefined, pauseReason: undefined });
    // 取消后不会再继续, 释放暂停任务保留的行数据
    const importRuntime = importRuntimes.get(taskId);
    importRuntimes.delete(taskId);
    clearImportFlush(taskId);
    // 已暂停的任务取消后才是真正的终态, 这时才通知调用方
    importRuntime?.options.onFinished?.();
    return;
  }

  if (task.status !== "running") {
    return;
  }

  if (task.type === "export") {
    // 生成阶段主线程被 ExcelJS 占满, 无法即时响应取消; 此时直接忽略取消请求, 任务最终完成
    if (task.canceling || task.finalizing) {
      return;
    }
    const exportRuntime = exportRuntimes.get(taskId);
    if (!exportRuntime) {
      return;
    }
    exportRuntime.cancelRequested = true;
    exportRuntime.controller?.abort();
    updateTask(taskId, { canceling: true });
    return;
  }

  if (task.canceling) {
    return;
  }

  const importRuntime = importRuntimes.get(taskId);
  if (!importRuntime) {
    return;
  }
  importRuntime.cancelRequested = true;
  updateTask(taskId, { canceling: true });
}

/** 移除任务; 执行中的任务先中断, 完成任务的 Blob 也会随引用释放 */
export function dismissTask(taskId: string) {
  const task = findTask(taskId);
  if (!task) {
    return;
  }

  if (task.status === "running") {
    controllers.get(taskId)?.abort();
  }
  exportRuntimes.delete(taskId);
  importRuntimes.delete(taskId);
  clearImportFlush(taskId);
  removeTask(taskId);
}

/** 退出登录/切换账号时清空当前用户的任务, 同时中断所有在途请求 */
export function resetTasks() {
  clearImportFlushTimer();
  resetStore();
}
