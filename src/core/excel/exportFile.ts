import { pad2 } from "../dateTime";
import type { FieldSchema } from "../schema";
import { exportExcel } from "./runtime";

/** 文件名里的时间戳使用本地时间, 与历史行为一致 */
function formatFileTimestamp(date: Date) {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`;
}

/** 生成 `标题_20261123153300` 形式的文件名(不含扩展名) */
export function makeExportFileName(title: string) {
  return `${title}_${formatFileTimestamp(new Date())}`;
}

export interface ExportRowsToFileOptions {
  title: string;
  fieldSchemas: FieldSchema[];
  rows: object[];
}

/**
 * 导出内存中的一批行: 按约定生成文件名并下载。
 * 只负责数据到文件, 不弹提示也不管理 loading;
 * 没有数据时抛出可直接展示的错误, 由调用方决定如何反馈。
 */
export async function exportRowsToFile(options: ExportRowsToFileOptions) {
  const { title, fieldSchemas, rows } = options;
  if (rows.length === 0) {
    throw new Error("没有可导出的数据");
  }

  await exportExcel(rows, fieldSchemas, makeExportFileName(title));
}
