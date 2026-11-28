import type { ImportRow } from "../excel/importRow";
import type { FieldSchema } from "../schema";
import type { ImportRowFieldError, ImportRowResult, PagedData } from "../types";

export type TaskStatus = "running" | "paused" | "completed" | "failed" | "canceled";
type TaskType = "export" | "import";

export interface TaskSample {
  time: number;
  processed: number;
}

export type ImportRowStatus = "queued" | "running" | "completed" | "failed" | "canceled" | "deleted";

export interface ImportRowState {
  status: ImportRowStatus;
  message?: string;
  fieldErrors?: ImportRowFieldError[];
  validationErrors?: Record<string, string>;
}

interface ImportFailure {
  index: number;
  rowNumber: number;
  message: string;
  fieldErrors?: ImportRowFieldError[];
}

export type ImportPauseReason = "batch-exception" | "failures" | "validation" | "user-pause";

export interface TaskItem {
  id: string;
  type: TaskType;
  title: string;
  status: TaskStatus;
  pausing?: boolean;
  total: number;
  processed: number;
  errorMessage?: string;
  /** 导入任务暂停原因; UI 用结构化原因判断, 不依赖 errorMessage 文案 */
  pauseReason?: ImportPauseReason;
  fileName?: string;
  blob?: Blob;
  failures?: ImportFailure[];
  rowStates?: ImportRowState[];
  /** 导入成功行数; 导出任务不使用 */
  successCount?: number;
  /** 导入失败行数; 导出任务不使用 */
  failureCount?: number;
  /** 导入中因前端校验待修复的行数 */
  validationFailedCount?: number;
  /** 导出任务正在生成文件/触发下载 */
  finalizing?: boolean;
  /** 任务正在取消(导入/导出), 在途批次或请求结束前保持该状态 */
  canceling?: boolean;
  samples: TaskSample[];
}

export interface TaskState {
  tasks: TaskItem[];
}

export interface ExportTaskOptions {
  title: string;
  fileName: string;
  fieldSchemas: FieldSchema[];
  exportRows: (params: Record<string, unknown>) => Promise<PagedData<object>>;
  /** 任务结束(成功/失败/取消)时回调一次, 用于埋点或清理 */
  onFinished?: () => void;
}

/** 导入批次异常(权限/系统/网络/结果数量不符等)时暂停任务, 不按普通行级失败继续执行 */
export class ImportPauseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportPauseError";
  }
}

export interface ImportTaskOptions {
  title: string;
  /** 唯一数据源: 行值、校验错误、行号都在这里, 提交时再派生接口 payload */
  rows: ImportRow[];
  fieldSchemas: FieldSchema[];
  /** 文件里实际存在的列; 更新时未包含的列表示不修改 */
  includedKeys: string[];
  importRows: (rows: ImportRow[]) => Promise<ImportRowResult[]>;
  /** 每批行数; 批越小单次请求越快, 默认 20 */
  batchSize?: number;
  onFinished?: () => void;
}

export interface ExportRuntime {
  options: ExportTaskOptions;
  cursorId?: number;
  rows: object[];
  total: number;
  cancelRequested: boolean;
  controller: AbortController | null;
}

export interface ImportRuntime {
  options: ImportTaskOptions;
  /** 每轮执行递增; 旧 run 的 finally 用它区分自己和新一轮 run 的资源 */
  runId: number;
  nextIndex: number;
  processed: number;
  successCount: number;
  failures: ImportFailure[];
  rowStates: ImportRowState[];
  validationFailedCount: number;
  pauseRequested: boolean;
  cancelRequested: boolean;
  deletedIndexes: Set<number>;
  skippedIndexes: Set<number>;
  /** 本轮执行累计的失败行数, 超过阈值触发暂停 */
  runFailureCount: number;
  /** 最近一次批次异常的原因(网络/超时等), 用于任务级暂停提示 */
  lastBatchErrorMessage?: string;
  controller: AbortController | null;
}
