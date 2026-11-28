import type { FieldSchema } from "../schema";
import { validateField } from "../schema/validate";

import { toEditorText, toEditorValue, toRawEditorValue } from "./importEditor";

/**
 * 导入行唯一数据源: values 保存用户在表格里看到/编辑的值, errors 保存当前校验错误.
 * 提交给接口的 payload 在真正导入时由 values 派生, 不再另外维护一份 payload.
 */
export interface ImportRow {
  key: string;
  rowNumber: number;
  values: Record<string, unknown>;
  errors: Record<string, string>;
  taskIndex?: number;
}

/**
 * 校验模式:
 * - parse: 输入是 Excel 单元格文本, 失败时转成编辑器值保留原始输入
 * - editor: 输入/输出都是编辑器值
 * - payload: 输出接口值, 任一字段失败直接抛错
 */
export type ImportValueMode = "parse" | "editor" | "payload";

interface ValidateImportValuesResult {
  values: Record<string, unknown>;
  errors: Record<string, string>;
}

/** 导入链路唯一的字段校验入口: 缺列跳过、空值取默认值、校验并转换 */
export function validateImportValues(
  values: Record<string, unknown>,
  fieldSchemas: FieldSchema[],
  includedKeys: string[],
  mode: ImportValueMode
): ValidateImportValuesResult {
  const includedKeySet = new Set(includedKeys);
  const validatedValues: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  fieldSchemas.forEach((field) => {
    // 文件里没有这一列: 不提交该字段, 后端更新时保留原值
    if (!includedKeySet.has(field.key)) {
      return;
    }

    const text = toEditorText(field, values[field.key]);
    const result = validateField(text.trim() === "" ? null : text, field);

    if (result.validateSuccess) {
      validatedValues[field.key] =
        mode === "payload" ? (result.validateValue ?? null) : toEditorValue(field, result.validateValue ?? null);
      return;
    }

    if (mode === "payload") {
      throw new Error(result.validateMessage);
    }

    // 失败字段保留原始输入, 暂停后重开任务时还能看到用户填的内容
    validatedValues[field.key] =
      mode === "parse" ? toRawEditorValue(field, values[field.key] as string | null) : values[field.key];
    errors[field.key] = result.validateMessage;
  });

  return { values: validatedValues, errors };
}

/** 从唯一数据源生成接口 payload; 缺列字段跳过, 保持"不修改"语义 */
export function buildImportPayload(row: ImportRow, fieldSchemas: FieldSchema[], includedKeys: string[]) {
  return validateImportValues(row.values, fieldSchemas, includedKeys, "payload").values;
}
