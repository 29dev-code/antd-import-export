import Decimal from "decimal.js";

import { optionLabels, optionValueOf } from "./optionMap";

import {
  formatDateParts,
  formatDateTimeParts,
  formatTimeParts,
  parseDateText,
  parseDateTimeText,
  parseTimeText,
} from "../dateTime";
import type {
  BooleanFieldSchema,
  FieldSchema,
  ListFieldSchema,
  MultipleChoiceFieldSchema,
  NumberFieldSchema,
  SingleChoiceFieldSchema,
  TextFieldSchema,
} from "./index";

import { resolveDefaultText } from "./defaultValue";
import { splitMultiValues } from "./multiValue";

/**
 * number 只接受十进制文本(可带指数, 如 1e3):
 * Decimal 还能解析 0x/0b/0o 和数字分隔符, 会把用户输入静默换成另一个数, 必须提前拒绝。
 */
const DECIMAL_TEXT_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

interface ValidateSuccess {
  validateSuccess: true;
  validateValue: unknown;
}

interface ValidateFail {
  validateSuccess: false;
  validateMessage: string;
}

export type ValidateResult = ValidateSuccess | ValidateFail;

export function validateTextField(value: string, fieldSchema: TextFieldSchema): ValidateResult {
  if ([...value].length > fieldSchema.property.max_length) {
    return {
      validateSuccess: false,
      validateMessage: `长度不能超过 ${fieldSchema.property.max_length}`,
    };
  }

  return { validateSuccess: true, validateValue: value };
}

export function validateNumberField(value: string, fieldSchema: NumberFieldSchema): ValidateResult {
  if (!DECIMAL_TEXT_PATTERN.test(value)) {
    return {
      validateSuccess: false,
      validateMessage: `不是有效数字`,
    };
  }

  // 全程用 Decimal: JS number 超过 2^53 会丢精度, 不能用来表示/比较这些字段
  let decimalValue: Decimal;
  try {
    decimalValue = new Decimal(value);
  } catch {
    return {
      validateSuccess: false,
      validateMessage: `不是有效数字`,
    };
  }

  if (!decimalValue.isFinite()) {
    return {
      validateSuccess: false,
      validateMessage: `不是有效数字`,
    };
  }

  // 精度按十进制文本判断; decimal.js 直接看小数位数, 不受浮点误差影响
  const precision = fieldSchema.property.precision;
  if (decimalValue.decimalPlaces() > precision) {
    return {
      validateSuccess: false,
      validateMessage: `精度不能超过 ${precision} 位小数`,
    };
  }

  const maxDigits = fieldSchema.property.max_digits;
  if (maxDigits !== undefined) {
    // Decimal(max_digits, precision) 的整数部分最多 max_digits - precision 位
    // 用十进制指数直接算位数; 不要 toFixed(0), 否则指数写法(如 1e999999999)会按数值大小分配超大字符串导致 OOM
    const integerDigits = decimalValue.isZero() ? 0 : Math.max(0, decimalValue.abs().e + 1);
    const maxIntegerDigits = maxDigits - precision;
    if (integerDigits > maxIntegerDigits) {
      return {
        validateSuccess: false,
        validateMessage: `整数部分不能超过 ${maxIntegerDigits} 位`,
      };
    }
  }

  if (fieldSchema.property.min_value !== undefined && decimalValue.lessThan(fieldSchema.property.min_value)) {
    return {
      validateSuccess: false,
      validateMessage: `不能小于 ${fieldSchema.property.min_value}`,
    };
  }

  if (fieldSchema.property.max_value !== undefined && decimalValue.greaterThan(fieldSchema.property.max_value)) {
    return {
      validateSuccess: false,
      validateMessage: `不能大于 ${fieldSchema.property.max_value}`,
    };
  }

  // 接口值使用精确十进制字符串, 避免调用方再转 Number 时丢精度
  return { validateSuccess: true, validateValue: decimalValue.toString() };
}

export function validateBooleanField(value: string, fieldSchema: BooleanFieldSchema): ValidateResult {
  if (value === fieldSchema.property.true_label) {
    return { validateSuccess: true, validateValue: true };
  }

  if (value === fieldSchema.property.false_label) {
    return { validateSuccess: true, validateValue: false };
  }

  return {
    validateSuccess: false,
    validateMessage: `内容必须是 ${fieldSchema.property.true_label}|${fieldSchema.property.false_label}`,
  };
}

export function validateDateField(value: string): ValidateResult {
  const parts = parseDateText(value);
  if (!parts) {
    return {
      validateSuccess: false,
      validateMessage: `不是有效的日期格式 YYYY-MM-DD`,
    };
  }

  return { validateSuccess: true, validateValue: formatDateParts(parts) };
}

export function validateTimeField(value: string): ValidateResult {
  // 秒是可选的: 带秒时保留精度, 秒为 0 时归一化成分钟, 与 datetime 的规则一致
  const parts = parseTimeText(value);
  if (!parts) {
    return {
      validateSuccess: false,
      validateMessage: `不是有效的时间格式 HH:mm 或 HH:mm:ss`,
    };
  }

  return { validateSuccess: true, validateValue: formatTimeParts(parts) };
}

export function validateDateTimeField(value: string): ValidateResult {
  // 秒是可选的: 带秒时保留精度, 秒为 0 时归一化成分钟, 避免下游多出没意义的 :00
  const parsed = parseDateTimeText(value);
  if (!parsed) {
    return {
      validateSuccess: false,
      validateMessage: `不是有效的日期时间格式 YYYY-MM-DD HH:mm 或 YYYY-MM-DD HH:mm:ss`,
    };
  }

  return { validateSuccess: true, validateValue: formatDateTimeParts(parsed.date, parsed.time) };
}

export function validateListField(value: string, fieldSchema: ListFieldSchema): ValidateResult {
  const valueList = splitMultiValues(value);

  if (valueList.length === 0 && fieldSchema.property.required) {
    return {
      validateSuccess: false,
      validateMessage: "不能为空",
    };
  }

  if (valueList.length > fieldSchema.property.list_max_length) {
    return {
      validateSuccess: false,
      validateMessage: `列表长度不能超过 ${fieldSchema.property.list_max_length}`,
    };
  }

  for (const item of valueList) {
    if ([...item].length > fieldSchema.property.text_max_length) {
      return {
        validateSuccess: false,
        validateMessage: `单项文本长度不能超过 ${fieldSchema.property.text_max_length}`,
      };
    }
  }

  return { validateSuccess: true, validateValue: valueList };
}

export function validateSingleChoiceField(value: string, fieldSchema: SingleChoiceFieldSchema): ValidateResult {
  const optionMap = fieldSchema.property.option_map;
  const internalValue = optionValueOf(optionMap, value);
  if (internalValue === undefined) {
    return {
      validateSuccess: false,
      validateMessage: `内容必须是 ${optionLabels(optionMap).join("|")}`,
    };
  }

  return {
    validateSuccess: true,
    validateValue: internalValue,
  };
}

export function validateMultipleChoiceField(value: string, fieldSchema: MultipleChoiceFieldSchema): ValidateResult {
  const valueList = splitMultiValues(value);
  const optionMap = fieldSchema.property.option_map;
  const validatedValues: string[] = [];

  if (valueList.length === 0 && fieldSchema.property.required) {
    return {
      validateSuccess: false,
      validateMessage: "不能为空",
    };
  }

  for (const label of valueList) {
    const internalValue = optionValueOf(optionMap, label);
    if (internalValue === undefined) {
      return {
        validateSuccess: false,
        validateMessage: `内容必须是 ${optionLabels(optionMap).join("|")}`,
      };
    }
    validatedValues.push(internalValue);
  }

  return { validateSuccess: true, validateValue: validatedValues };
}

/** 空字符串/纯空白, 以及只包含分隔符的 list/multiple 都视为空值 */
function isEmptyValue(value: string, fieldSchema: FieldSchema) {
  if (value.trim() === "") {
    return true;
  }
  if (fieldSchema.type === "list" || fieldSchema.type === "multiple_choice") {
    return splitMultiValues(value).length === 0;
  }
  return false;
}

function validateNonEmptyField(value: string, fieldSchema: FieldSchema): ValidateResult {
  if (fieldSchema.type === "text") {
    return validateTextField(value, fieldSchema);
  }

  if (fieldSchema.type === "number") {
    return validateNumberField(value, fieldSchema);
  }

  if (fieldSchema.type === "boolean") {
    return validateBooleanField(value, fieldSchema);
  }

  if (fieldSchema.type === "date") {
    return validateDateField(value);
  }

  if (fieldSchema.type === "time") {
    return validateTimeField(value);
  }

  if (fieldSchema.type === "datetime") {
    return validateDateTimeField(value);
  }

  if (fieldSchema.type === "list") {
    return validateListField(value, fieldSchema);
  }

  if (fieldSchema.type === "single_choice") {
    return validateSingleChoiceField(value, fieldSchema);
  }

  if (fieldSchema.type === "multiple_choice") {
    return validateMultipleChoiceField(value, fieldSchema);
  }

  throw new Error("未知的字段类型");
}

export function validateField(value: string | null, fieldSchema: FieldSchema): ValidateResult {
  // 空单元格/空文本统一走默认值: 有可校验的默认文本时按输入校验一次;
  // 配置了空默认值(""/[]/纯空白)则直接提交, 未配置默认值才判断 required
  const normalizedValue = value !== null && isEmptyValue(value, fieldSchema) ? null : value;
  if (normalizedValue === null) {
    const { text: defaultText, error: defaultError } = resolveDefaultText(fieldSchema);
    if (defaultError) {
      return { validateSuccess: false, validateMessage: defaultError };
    }
    if (defaultText === null) {
      // 配置了默认值(包括 ""/[])就按配置提交; 只有 null/undefined 才算未配置
      if (fieldSchema.property.default_value !== null && fieldSchema.property.default_value !== undefined) {
        return { validateSuccess: true, validateValue: fieldSchema.property.default_value };
      }
      if (fieldSchema.property.required) {
        return { validateSuccess: false, validateMessage: "不能为空" };
      }
      return { validateSuccess: true, validateValue: fieldSchema.property.default_value };
    }
    return validateNonEmptyField(defaultText, fieldSchema);
  }

  return validateNonEmptyField(normalizedValue, fieldSchema);
}
