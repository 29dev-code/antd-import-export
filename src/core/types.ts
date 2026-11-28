/** 分页数据: 导入导出只依赖这个最小结构, 具体请求库由使用方决定 */
export interface PagedData<Row extends object = Record<string, unknown>> {
  count: number;
  results: Row[];
}

export type ImportRowFieldError = Record<string, string>;

/** 批量导入接口返回的单行原始错误 body; 空对象表示成功 */
export type ImportRowErrorBody = Record<string, unknown>;

/** 单行导入结果: 成功行是空对象, 失败行带行级错误 */
export type ImportRowResult =
  | { success: true }
  | { success: false; message?: string; fieldErrors?: ImportRowFieldError[] };
