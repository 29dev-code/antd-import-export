import type { FieldSchema } from "./index";
import { joinMultiValues } from "./multiValue";
import { optionLabelOf } from "./optionMap";

interface DefaultTextResult {
  /** 交给 validateField 的文本; null 表示没有默认值或默认值为空 */
  text: string | null;
  /** 默认值本身不合法时的可读错误 */
  error?: string;
}

/**
 * 默认值统一使用接口值:
 * - boolean 是 true/false, 展示时才换成 true_label/false_label
 * - choice 是 option_map 的 key(接口内部值; 多选为 key 数组), 这里用 key 查成选项文案, 以便复用文本校验
 * - list 是 string[]
 *
 * 返回的 text 可以直接交给 validateField, 由它完成类型校验和规范化.
 */
export function resolveDefaultText(field: FieldSchema): DefaultTextResult {
  const defaultValue = field.property.default_value;
  if (defaultValue === null || defaultValue === undefined) {
    return { text: null };
  }

  if (field.type === "boolean") {
    if (typeof defaultValue !== "boolean") {
      return { text: null, error: `默认值 ${JSON.stringify(defaultValue)} 必须是布尔值` };
    }
    return { text: defaultValue ? field.property.true_label : field.property.false_label };
  }

  if (field.type === "single_choice") {
    if (typeof defaultValue !== "string") {
      return { text: null, error: `默认值 ${JSON.stringify(defaultValue)} 必须是选项内部值` };
    }
    const text = defaultValue.trim();
    if (text === "") {
      return { text: null };
    }
    const label = optionLabelOf(field.property.option_map, text);
    if (!label) {
      return { text: null, error: `默认值 ${JSON.stringify(defaultValue)} 不是有效的选项内部值` };
    }
    return { text: label };
  }

  if (field.type === "multiple_choice") {
    if (!Array.isArray(defaultValue)) {
      return { text: null, error: "默认值必须是选项内部值数组" };
    }
    if (defaultValue.length === 0) {
      return { text: null };
    }

    const labels: string[] = [];
    for (const item of defaultValue) {
      const text = String(item);
      const label = optionLabelOf(field.property.option_map, text);
      if (!label) {
        return { text: null, error: `默认值 ${JSON.stringify(item)} 不是有效的选项内部值` };
      }
      labels.push(label);
    }
    return { text: joinMultiValues(labels) };
  }

  if (field.type === "list") {
    if (!Array.isArray(defaultValue)) {
      return { text: null, error: "默认值必须是数组" };
    }
    if (defaultValue.length === 0) {
      return { text: null };
    }
    const text = joinMultiValues(defaultValue);
    return { text: text.trim() === "" ? null : text };
  }

  const text = String(defaultValue);
  return { text: text.trim() === "" ? null : text };
}
