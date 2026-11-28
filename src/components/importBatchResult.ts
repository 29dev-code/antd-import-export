import type { ImportRowErrorBody, ImportRowFieldError, ImportRowResult } from "../core/types";

/**
 * 把接口返回的单行错误体转成任务行结果。
 * 错误体 key 在 FieldSchema 中 = 字段错误; 不在 = 整行错误(消息保留 key, 便于排查)。
 * 不依赖 detail / non_field_errors 等具体后端约定, 任意后端在 importRows 里转换成这个形状即可。
 */
export function parseImportBatchResult(result: ImportRowErrorBody, fieldKeys: ReadonlySet<string>): ImportRowResult {
  if (Object.keys(result).length === 0) {
    return { success: true };
  }

  const fieldErrors: ImportRowFieldError[] = [];
  const messageParts: string[] = [];
  Object.entries(result).forEach(([key, value]) => {
    const messages = Array.isArray(value) ? value : [value];
    messages.forEach((item) => {
      const message = String(item);
      if (fieldKeys.has(key)) {
        fieldErrors.push({ [key]: message });
      } else {
        messageParts.push(message);
      }
    });
  });

  return {
    success: false,
    ...(messageParts.length > 0 ? { message: messageParts.join("\n") } : {}),
    ...(fieldErrors.length > 0 ? { fieldErrors } : {}),
  };
}
