/** 导出统一用英文分号; 导入兼容中英文分号 */
export const MULTI_VALUE_SEPARATOR = ";";

const MULTI_VALUE_PATTERN = /[;；]/;

export function joinMultiValues(values: unknown[]) {
  return values.map((value) => String(value)).join(MULTI_VALUE_SEPARATOR);
}

export function splitMultiValues(value: string) {
  return value
    .split(MULTI_VALUE_PATTERN)
    .map((item) => item.trim())
    .filter(Boolean);
}
