import Decimal from "decimal.js";

import type { FieldSchema } from "../schema";
import { joinMultiValues, splitMultiValues } from "../schema/multiValue";
import { optionLabelOf } from "../schema/optionMap";

function optionLabel(field: FieldSchema, value: unknown) {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (field.type === "single_choice" || field.type === "multiple_choice") {
    return optionLabelOf(field.property.option_map, value) ?? String(value);
  }
  return String(value);
}

/** 接口值 -> 表格/表单里的展示值 */
export function toEditorValue(field: FieldSchema, value: unknown) {
  if (field.type === "boolean") {
    if (value === true) {
      return field.property.true_label;
    }
    if (value === false) {
      return field.property.false_label;
    }
    return undefined;
  }

  if (field.type === "single_choice") {
    return optionLabel(field, value);
  }

  if (field.type === "multiple_choice") {
    return Array.isArray(value) ? value.map((item) => optionLabel(field, item)).filter(Boolean) : [];
  }

  if (field.type === "list") {
    return Array.isArray(value) ? joinMultiValues(value) : "";
  }

  if (field.type === "number") {
    if (typeof value === "number" || typeof value === "string") {
      return String(value);
    }
    if (Decimal.isDecimal(value)) {
      return value.toString();
    }
    return undefined;
  }

  return value === null || value === undefined ? "" : String(value);
}

/** 原始单元格文本 -> 编辑器值; 只用于校验失败、尚未规范化的字段 */
export function toRawEditorValue(field: FieldSchema, value: string | null) {
  if (value === null) {
    return field.type === "multiple_choice" ? [] : "";
  }

  if (field.type === "multiple_choice") {
    return splitMultiValues(value);
  }

  return value;
}

/** 表格/表单里的展示值 -> 交给 validateField 的文本 */
export function toEditorText(field: FieldSchema, value: unknown) {
  if (value === null || value === undefined) {
    return "";
  }

  if (field.type === "boolean" || field.type === "single_choice") {
    return String(value);
  }

  if (field.type === "multiple_choice" || field.type === "list") {
    return Array.isArray(value) ? joinMultiValues(value) : String(value);
  }

  return String(value);
}
