import type { ImportRow } from "../core/excel/importRow";
import type { TaskItem } from "../core/task";
import { formatTaskRemainingSeconds } from "../core/task";

export type DataStatusKey = "valid" | "invalid";
export type ImportStatusKey = "pending" | "running" | "completed" | "failed" | "canceled";

export function getTaskMeta(task: TaskItem) {
  if (task.canceling) {
    return { label: "正在取消", color: "warning" };
  }
  if (task.pausing) {
    return { label: "正在暂停", color: "warning" };
  }

  switch (task.status) {
    case "running":
      return { label: "进行中", color: "processing" };
    case "paused":
      return { label: "已暂停", color: "warning" };
    case "completed":
      return { label: "已完成", color: "success" };
    case "failed":
      return { label: "失败", color: "error" };
    case "canceled":
      return { label: "已取消", color: "warning" };
  }
}

export function getRemainingTimeText(task: TaskItem, remainingSeconds: number | null) {
  if (task.canceling) {
    return "正在取消...";
  }
  if (task.pausing) {
    return "正在暂停...";
  }

  switch (task.status) {
    case "running":
      return `预计剩余 ${formatTaskRemainingSeconds(remainingSeconds)}`;
    default:
      return null;
  }
}

export function getTaskProgressStatus(task: TaskItem) {
  switch (task.status) {
    case "failed":
      return "exception";
    case "completed":
      return "success";
    default:
      return "normal";
  }
}

export const dataStatusMeta: Record<DataStatusKey, { label: string; color: string }> = {
  valid: { label: "已校验", color: "success" },
  invalid: { label: "校验失败", color: "error" },
};

export const importStatusMeta: Record<ImportStatusKey, { label: string; color: string }> = {
  pending: { label: "待导入", color: "default" },
  running: { label: "进行中", color: "processing" },
  completed: { label: "已完成", color: "success" },
  failed: { label: "导入失败", color: "error" },
  canceled: { label: "已取消", color: "warning" },
};

export function getDataStatusKey(record: ImportRow): DataStatusKey {
  return Object.keys(record.errors).length > 0 ? "invalid" : "valid";
}

export function getImportStatusKey(record: ImportRow, taskId: string | undefined, task: TaskItem | undefined): ImportStatusKey {
  if (!taskId) {
    return "pending";
  }
  if (record.taskIndex === undefined) {
    return "pending";
  }

  switch (task?.rowStates?.[record.taskIndex]?.status) {
    case "running":
      return "running";
    case "completed":
      return "completed";
    case "failed":
      return "failed";
    case "canceled":
      return "canceled";
    default:
      return "pending";
  }
}
