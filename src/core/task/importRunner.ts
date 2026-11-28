import type { ImportRow } from "../excel/importRow";
import { appendSample } from "./stats";
import { addTask, controllers, findTask, importRuntimes, makeTaskId, updateTask } from "./store";
import { ImportPauseError } from "./types";
import type { ImportPauseReason, ImportRowState, ImportRuntime, ImportTaskOptions, TaskItem } from "./types";

/** 一次导入里失败超过这个行数就自动暂停, 避免整批数据一起失败 */
const IMPORT_PAUSE_FAILURE_COUNT = 100;

/** 每批行数的默认值与上限; 上限与后端约定一致 */
const DEFAULT_BATCH_SIZE = 20;
const MAX_BATCH_SIZE = 200;

/** 同时执行的批次数; 内部固定值, 不对外暴露参数 */
const IMPORT_CONCURRENCY = 3;

/** 导入行状态高频变化, 合批后再通知 UI, 避免每行都复制 2 万行状态并触发全量重渲染 */
const IMPORT_UI_FLUSH_INTERVAL = 100;
const dirtyImportTaskIds = new Set<string>();
let importFlushTimer: ReturnType<typeof setTimeout> | null = null;

function updateImportRowState(taskId: string, rowIndex: number, rowState: Partial<ImportRowState>) {
  const runtime = importRuntimes.get(taskId);
  if (!runtime) {
    return;
  }

  runtime.rowStates[rowIndex] = { ...runtime.rowStates[rowIndex], ...rowState };
  scheduleImportFlush(taskId);
}

function scheduleImportFlush(taskId: string) {
  dirtyImportTaskIds.add(taskId);
  if (importFlushTimer !== null) {
    return;
  }

  importFlushTimer = setTimeout(() => {
    importFlushTimer = null;
    const taskIds = [...dirtyImportTaskIds];
    dirtyImportTaskIds.clear();
    taskIds.forEach(flushImportTask);
  }, IMPORT_UI_FLUSH_INTERVAL);
}

export function clearImportFlush(taskId: string) {
  dirtyImportTaskIds.delete(taskId);
}

/** 清空合批队列与定时器; 退出登录、清空任务时调用 */
export function clearImportFlushTimer() {
  dirtyImportTaskIds.clear();
  if (importFlushTimer !== null) {
    clearTimeout(importFlushTimer);
    importFlushTimer = null;
  }
}

function importTaskPatch(taskId: string, runtime: ImportRuntime) {
  return {
    processed: runtime.processed,
    total: importActiveTotal(runtime),
    successCount: runtime.successCount,
    failureCount: runtime.failures.length,
    validationFailedCount: runtime.validationFailedCount,
    failures: runtime.failures.slice(),
    rowStates: runtime.rowStates.slice(),
    samples: appendSample(findTask(taskId)?.samples ?? [], runtime.processed),
  };
}

function flushImportTask(taskId: string) {
  const runtime = importRuntimes.get(taskId);
  if (!runtime || !findTask(taskId)) {
    return;
  }
  updateTask(taskId, importTaskPatch(taskId, runtime));
}

function importActiveTotal(runtime: ImportRuntime) {
  return runtime.options.rows.length - runtime.deletedIndexes.size;
}

/**
 * 请求暂停: 停止取新批次, 已经发出的批次继续等待结果。
 * 用户点击、导入异常、连续失败自动暂停都走这里, 统一 pausing 的 UI 状态。
 */
function requestImportPause(taskId: string, runtime: ImportRuntime) {
  if (runtime.pauseRequested) {
    return;
  }
  runtime.pauseRequested = true;
  updateTask(taskId, { pausing: true });
}

/** 批次异常(网络/超时等)时, 任务级提示带上异常原因 */
function batchExceptionPrefix(runtime: ImportRuntime) {
  return runtime.lastBatchErrorMessage ? `导入异常：${runtime.lastBatchErrorMessage}；` : "";
}

function importErrorMessage(runtime: ImportRuntime) {
  return `${batchExceptionPrefix(runtime)}成功 ${runtime.successCount} 条, 失败 ${runtime.failures.length} 条, 可修正失败行后继续`;
}

/** 每批提交的行数: 默认 20; 小于 1/非数字回落到默认, 超过 200 按 200 */
function normalizeBatchSize(value: number | undefined) {
  if (value === undefined) {
    return DEFAULT_BATCH_SIZE;
  }
  const size = Math.floor(value);
  if (!Number.isFinite(size) || size < 1) {
    return DEFAULT_BATCH_SIZE;
  }
  return Math.min(size, MAX_BATCH_SIZE);
}

async function executeImport(taskId: string, runtime: ImportRuntime, controller: AbortController) {
  const rowCount = runtime.options.rows.length;
  runtime.controller = controller;
  runtime.pauseRequested = false;
  runtime.cancelRequested = false;
  runtime.runFailureCount = 0;
  runtime.lastBatchErrorMessage = undefined;

  if (rowCount === 0) {
    updateTask(taskId, { status: "failed", pausing: false, errorMessage: "没有可导入的数据" });
    runtime.options.onFinished?.();
    return;
  }

  updateTask(taskId, {
    ...importTaskPatch(taskId, runtime),
    status: "running",
    samples: [{ time: Date.now(), processed: runtime.processed }],
  });

  const batchSize = normalizeBatchSize(runtime.options.batchSize);

  // 多个并发批次共享 nextIndex; 每批只从尚未处理的待导入行中取
  const takeBatchIndexes = () => {
    const indexes: number[] = [];
    while (indexes.length < batchSize) {
      const index = runtime.nextIndex;
      runtime.nextIndex += 1;
      if (index >= rowCount) {
        break;
      }
      // 暂停时删掉的行、继续任务时已导入成功的行、校验失败待修复的行都跳过
      if (runtime.deletedIndexes.has(index)) {
        continue;
      }
      // 这里必须读运行时状态: 任务快照里的 rowStates 可能滞后一次合批
      if (runtime.rowStates[index]?.status === "completed") {
        continue;
      }
      if (runtime.skippedIndexes.has(index)) {
        continue;
      }
      indexes.push(index);
    }
    return indexes;
  };

  const runBatchLoop = async () => {
    while (true) {
      if (controller.signal.aborted || runtime.pauseRequested || runtime.cancelRequested) {
        return;
      }

      const batchIndexes = takeBatchIndexes();
      if (batchIndexes.length === 0) {
        return;
      }
      batchIndexes.forEach((index) => {
        updateImportRowState(taskId, index, { status: "running", message: undefined, fieldErrors: undefined });
      });

      try {
        const batchRows = batchIndexes.map((index) => runtime.options.rows[index]);
        const results = await runtime.options.importRows(batchRows);
        // 导入的 abort 只来自 dismiss/reset(暂停不 abort): 任务已被移除, 结果无需写回
        if (controller.signal.aborted) {
          return;
        }
        if (results.length !== batchIndexes.length) {
          throw new ImportPauseError("导入接口返回结果数量不正确, 任务已暂停");
        }

        results.forEach((result, position) => {
          const index = batchIndexes[position];
          const row = runtime.options.rows[index];
          if (result.success) {
            runtime.successCount += 1;
            updateImportRowState(taskId, index, { status: "completed", fieldErrors: undefined });
            return;
          }

          runtime.failures.push({
            index,
            rowNumber: row.rowNumber,
            message: result.message ?? "导入失败",
            fieldErrors: result.fieldErrors,
          });
          updateImportRowState(taskId, index, {
            status: "failed",
            message: result.message,
            fieldErrors: result.fieldErrors,
          });
          runtime.runFailureCount += 1;
          if (runtime.runFailureCount > IMPORT_PAUSE_FAILURE_COUNT) {
            requestImportPause(taskId, runtime);
          }
        });
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        const isPauseError = error instanceof ImportPauseError;
        // 整批请求失败时无法确定服务端是否已写入, 提示用户核对, 避免直接重试造成重复
        const reason = error instanceof Error ? error.message : "导入失败";
        runtime.lastBatchErrorMessage = reason;
        const message = `${reason}（该批结果未知，重试可能重复）`;
        batchIndexes.forEach((index) => {
          runtime.failures.push({
            index,
            rowNumber: runtime.options.rows[index].rowNumber,
            message,
          });
          updateImportRowState(taskId, index, { status: "failed", message });
          runtime.runFailureCount += 1;
        });
        // ImportPauseError(权限/系统/结果数量不符等)不是行级校验失败, 暂停后续调度;
        // 其他异常按失败行累计, 超过阈值再暂停。
        // 这里不能 abort: 调用方的 importRows 拿不到 signal, abort 不会中断已经发出的请求,
        // 只会让在途批次的结果被丢弃; 这些行会被当成待导入重新提交, 造成重复写入。
        if (isPauseError || runtime.runFailureCount > IMPORT_PAUSE_FAILURE_COUNT) {
          requestImportPause(taskId, runtime);
        }
      } finally {
        runtime.processed += batchIndexes.length;
        scheduleImportFlush(taskId);
      }
    }
  };

  const concurrencyCount = Math.min(IMPORT_CONCURRENCY, Math.max(1, rowCount));
  await Promise.all(Array.from({ length: concurrencyCount }, () => runBatchLoop()));

  runtime.controller = null;
  if (!findTask(taskId)) {
    return;
  }

  finishImportRun(taskId, runtime, controller);
}

/** 把还没出结果的行改成指定终态 */
function cancelOpenRows(runtime: ImportRuntime) {
  runtime.rowStates = runtime.rowStates.map((rowState) =>
    rowState.status === "queued" || rowState.status === "running" ? { status: "canceled" as const } : rowState
  );
}

/** 暂停提示: 有失败行时带上累计条数 */
function pauseMessage(runtime: ImportRuntime) {
  return runtime.failures.length > 0
    ? `${batchExceptionPrefix(runtime)}累计失败 ${runtime.failures.length} 条, 任务已暂停, 可继续导入`
    : undefined;
}

/** 暂停原因: 供 UI 结构化判断(是否异常暂停/校验待修复/用户主动暂停), 不依赖文案 */
function importPauseReason(runtime: ImportRuntime): ImportPauseReason {
  if (runtime.lastBatchErrorMessage) {
    return "batch-exception";
  }
  if (runtime.failures.length > 0) {
    return "failures";
  }
  const skippedCount = [...runtime.skippedIndexes].filter((index) => !runtime.deletedIndexes.has(index)).length;
  if (skippedCount > 0) {
    return "validation";
  }
  return "user-pause";
}

/** 写入本轮结束状态并通知调用方, 结束状态只落一次 */
function settleImport(taskId: string, runtime: ImportRuntime, patch: Partial<TaskItem>) {
  const pauseReason = patch.status === "paused" ? importPauseReason(runtime) : undefined;
  updateTask(taskId, { ...importTaskPatch(taskId, runtime), pausing: false, ...patch, pauseReason });
  // 暂停不是终态, 用户可以继续; 只有成功/失败/取消才通知调用方
  if (patch.status !== "paused") {
    runtime.options.onFinished?.();
  }
}

/**
 * 导入结束后的状态判定: 取消 / 暂停 / 完成。
 * 每轮只会命中其中一条, 顺序就是优先级: 取消 > 暂停 > 有失败行 > 有跳过行 > 完成。
 */
function finishImportRun(taskId: string, runtime: ImportRuntime, controller: AbortController) {
  clearImportFlush(taskId);

  if (runtime.cancelRequested) {
    cancelOpenRows(runtime);
    settleImport(taskId, runtime, { status: "canceled", canceling: false });
    return;
  }

  if (controller.signal.aborted) {
    cancelOpenRows(runtime);
    settleImport(taskId, runtime, { status: "canceled", canceling: false });
    return;
  }

  if (runtime.pauseRequested && runtime.nextIndex < runtime.options.rows.length) {
    settleImport(taskId, runtime, { status: "paused", errorMessage: pauseMessage(runtime) });
    return;
  }

  if (runtime.failures.length > 0) {
    // 失败行修正后还能继续, 不落成终态失败
    settleImport(taskId, runtime, { status: "paused", errorMessage: importErrorMessage(runtime) });
    return;
  }

  const skippedCount = [...runtime.skippedIndexes].filter((index) => !runtime.deletedIndexes.has(index)).length;
  if (skippedCount > 0) {
    settleImport(taskId, runtime, { status: "paused", errorMessage: `有 ${skippedCount} 条校验失败数据待修复` });
    return;
  }

  settleImport(taskId, runtime, { status: "completed" });
}

function startImportTask(taskId: string, runtime: ImportRuntime) {
  const controller = new AbortController();
  const runId = runtime.runId + 1;
  runtime.runId = runId;
  controllers.set(taskId, controller);
  void executeImport(taskId, runtime, controller).finally(() => {
    // 暂停后可能马上 continue, 旧 run 的 finally 会在新一轮启动之后才执行;
    // 只有 runId 仍然匹配时才清理, 避免删掉新 run 的 controller/runtime
    if (runtime.runId !== runId) {
      return;
    }
    controllers.delete(taskId);
    dirtyImportTaskIds.delete(taskId);
    // 暂停任务保留运行时以便继续; 终态任务释放行数据, 只保留状态供弹窗展示
    if (findTask(taskId)?.status !== "paused") {
      importRuntimes.delete(taskId);
    }
  });
}

/** 新增并立即执行导入任务; 内部固定 3 个并发批次 */
export function enqueueImport(options: ImportTaskOptions) {
  const id = makeTaskId();
  const rowStates = options.rows.map((row) => ({
    status: "queued" as const,
    validationErrors: Object.keys(row.errors).length > 0 ? row.errors : undefined,
  }));
  const skippedIndexes = new Set(options.rows.flatMap((row, index) => (Object.keys(row.errors).length > 0 ? [index] : [])));
  const validationFailedCount = skippedIndexes.size;
  const task: TaskItem = {
    id,
    type: "import",
    title: options.title,
    status: "running",
    total: options.rows.length,
    processed: 0,
    canceling: false,
    successCount: 0,
    failureCount: 0,
    validationFailedCount,
    rowStates,
    failures: [],
    samples: [],
  };

  const runtime: ImportRuntime = {
    options,
    runId: 0,
    nextIndex: 0,
    processed: 0,
    successCount: 0,
    failures: [],
    rowStates,
    validationFailedCount,
    pauseRequested: false,
    cancelRequested: false,
    deletedIndexes: new Set<number>(),
    skippedIndexes,
    runFailureCount: 0,
    controller: null,
  };
  importRuntimes.set(id, runtime);
  addTask(task);
  startImportTask(id, runtime);
  return id;
}

/**
 * 继续导入: 从头扫一遍, 只执行非已完成行, 让暂停/失败后编辑过的行重新提交.
 */
export function continueTask(taskId: string) {
  const task = findTask(taskId);
  if (!task) {
    return;
  }

  const canContinue = task.type === "import" && task.status === "paused";
  if (!canContinue) {
    return;
  }

  const runtime = importRuntimes.get(taskId);
  if (!runtime) {
    return;
  }

  const completedCount = runtime.rowStates.filter((row) => row.status === "completed").length;
  const rowStates = runtime.rowStates.map((rowState) =>
    rowState.status === "completed" || rowState.status === "deleted"
      ? rowState
      : { status: "queued" as const, validationErrors: rowState.validationErrors }
  );
  const validationFailedCount = rowStates.filter(
    (rowState) => rowState.validationErrors && Object.keys(rowState.validationErrors).length > 0
  ).length;

  runtime.rowStates = rowStates;
  runtime.validationFailedCount = validationFailedCount;
  runtime.nextIndex = 0;
  runtime.processed = completedCount;
  runtime.successCount = completedCount;
  runtime.failures = [];
  runtime.pauseRequested = false;
  runtime.cancelRequested = false;
  runtime.runFailureCount = 0;
  runtime.lastBatchErrorMessage = undefined;

  updateTask(taskId, {
    status: "running",
    pausing: false,
    canceling: false,
    processed: completedCount,
    successCount: completedCount,
    failureCount: 0,
    validationFailedCount,
    failures: [],
    rowStates,
    errorMessage: undefined,
    pauseReason: undefined,
  });
  startImportTask(taskId, runtime);
}

/** 暂停导入: 停止取新批次, 等在途批次返回后进入 paused; 不 abort 已发出的请求 */
export function pauseTask(taskId: string) {
  const task = findTask(taskId);
  if (!task || task.type !== "import" || task.status !== "running" || task.canceling || task.pausing) {
    return;
  }

  const runtime = importRuntimes.get(taskId);
  if (!runtime) {
    return;
  }
  requestImportPause(taskId, runtime);
}

/** 暂停时保存待导入行的编辑结果, 继续任务时使用新数据 */
export function updateImportRowData(taskId: string, rowIndex: number, row: ImportRow) {
  const task = findTask(taskId);
  const runtime = importRuntimes.get(taskId);
  if (!task || task.type !== "import" || (task.status !== "paused" && task.status !== "failed") || !runtime) {
    return;
  }
  const status = task.rowStates?.[rowIndex]?.status;
  if (status !== "queued" && status !== "failed") {
    return;
  }

  runtime.options.rows[rowIndex] = row;
}

/** 校验失败行仍留在任务里, 只标记跳过并保存校验错误; 修复后取消标记即可, 不移动数组 */
export function setImportRowValidation(taskId: string, rowIndex: number, validationErrors: Record<string, string>) {
  const task = findTask(taskId);
  const runtime = importRuntimes.get(taskId);
  if (!task || task.type !== "import" || !runtime || (task.status !== "paused" && task.status !== "failed")) {
    return;
  }

  const hasErrors = Object.keys(validationErrors).length > 0;
  const currentValidationErrors = runtime.rowStates[rowIndex]?.validationErrors;
  const hadErrors = Boolean(currentValidationErrors && Object.keys(currentValidationErrors).length > 0);

  if (hasErrors) {
    runtime.skippedIndexes.add(rowIndex);
    if (!hadErrors) {
      runtime.validationFailedCount += 1;
    }
  } else {
    runtime.skippedIndexes.delete(rowIndex);
    if (hadErrors) {
      runtime.validationFailedCount -= 1;
    }
  }

  runtime.rowStates[rowIndex] = {
    ...runtime.rowStates[rowIndex],
    validationErrors: hasErrors ? validationErrors : undefined,
  };
  // 行状态校验错误同步回唯一数据源, 暂停后继续时能还原问题字段
  runtime.options.rows[rowIndex] = {
    ...runtime.options.rows[rowIndex],
    errors: validationErrors,
  };
  updateTask(taskId, {
    validationFailedCount: runtime.validationFailedCount,
    rowStates: runtime.rowStates.slice(),
  });
}

/** 暂停时删除待导入/失败行: 从后续调度中跳过; 已完成/进行中的行不允许删除 */
export function deleteImportRows(taskId: string, rowIndexes: number[]) {
  const task = findTask(taskId);
  const runtime = importRuntimes.get(taskId);
  if (!task || task.type !== "import" || task.status !== "paused" || !runtime) {
    return;
  }

  rowIndexes.forEach((index) => {
    const rowState = runtime.rowStates[index];
    if (rowState?.status !== "queued" && rowState?.status !== "failed") {
      return;
    }
    if (rowState.validationErrors && Object.keys(rowState.validationErrors).length > 0) {
      runtime.validationFailedCount -= 1;
    }
    if (rowState.status === "failed") {
      runtime.failures = runtime.failures.filter((failure) => failure.index !== index);
    }
    runtime.deletedIndexes.add(index);
    runtime.rowStates[index] = { status: "deleted", fieldErrors: undefined };
  });

  updateTask(taskId, {
    total: importActiveTotal(runtime),
    failureCount: runtime.failures.length,
    failures: runtime.failures.slice(),
    validationFailedCount: runtime.validationFailedCount,
    rowStates: runtime.rowStates.slice(),
  });
}

