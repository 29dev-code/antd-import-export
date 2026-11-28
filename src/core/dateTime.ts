/**
 * 日期与时间的唯一实现: 输入解析、真实日期校验、规范化输出、ExcelJS Date 转换与导出展示都在这里。
 * 校验(validate)、导入解析(parseSheet)、导出展示(worksheet)必须复用本模块, 不要另写格式化规则。
 *
 * 约定:
 * - date: 严格 YYYY-MM-DD (4-2-2), 且必须是真实存在的日期
 * - time: H:mm / HH:mm / H:mm:ss / HH:mm:ss, 小时可 1 位, 分秒必须 2 位
 * - datetime: YYYY-MM-DD 后接空白和 time
 * - 输出统一补零; 秒为 0 时不带秒
 * - ExcelJS 的日期单元格按 UTC 还原; 导出侧的 Date 也按 UTC 解释, 保证导入导出与浏览器时区无关
 */

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export interface TimeParts {
  hour: number;
  minute: number;
  second: number;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

/**
 * 接口值里可能出现的 ISO-8601 形态; 只按字面墙钟取分量, 不做时区换算,
 * 避免导出结果随浏览器时区变化。小数秒只允许跟在秒后面。
 */
const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

/** 两位补零: 月、日、时、分、秒在拼文本时补齐; 年份另行补到 4 位 */
export function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function isRealDate({ year, month, day }: DateParts) {
  if (year < 1 || month < 1 || month > 12 || day < 1) {
    return false;
  }
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/** 解析日期文本; 非法或非字符串返回 null。只接受 4-2-2 且真实存在的日期 */
export function parseDateText(text: unknown): DateParts | null {
  if (typeof text !== "string") {
    return null;
  }
  const matched = DATE_PATTERN.exec(text.trim());
  if (!matched) {
    return null;
  }
  const parts = { year: Number(matched[1]), month: Number(matched[2]), day: Number(matched[3]) };
  return isRealDate(parts) ? parts : null;
}

/** 解析时间文本; 非法或非字符串返回 null。小时可 1 位, 分秒必须 2 位, 缺秒按 0 处理 */
export function parseTimeText(text: unknown): TimeParts | null {
  if (typeof text !== "string") {
    return null;
  }
  const matched = TIME_PATTERN.exec(text.trim());
  if (!matched) {
    return null;
  }
  return {
    hour: Number(matched[1]),
    minute: Number(matched[2]),
    second: matched[3] === undefined ? 0 : Number(matched[3]),
  };
}

/** 解析日期时间文本; 日期与时间之间允许任意空白, 非法或非字符串返回 null */
export function parseDateTimeText(text: unknown): { date: DateParts; time: TimeParts } | null {
  if (typeof text !== "string") {
    return null;
  }
  const segments = text.trim().split(/\s+/);
  if (segments.length !== 2) {
    return null;
  }
  const date = parseDateText(segments[0]);
  const time = parseTimeText(segments[1]);
  return date && time ? { date, time } : null;
}

export function formatDateParts({ year, month, day }: DateParts) {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

/** 时间统一补零; 秒为 0 时不带秒 */
export function formatTimeParts({ hour, minute, second }: TimeParts) {
  const text = `${pad2(hour)}:${pad2(minute)}`;
  return second === 0 ? text : `${text}:${pad2(second)}`;
}

export function formatDateTimeParts(date: DateParts, time: TimeParts) {
  return `${formatDateParts(date)} ${formatTimeParts(time)}`;
}

/** ExcelJS 的日期单元格按 UTC 还原, 这里使用 UTC getter 与之保持一致 */
export function datePartsFromDate(date: Date): DateParts {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

export function timePartsFromDate(date: Date): TimeParts {
  return { hour: date.getUTCHours(), minute: date.getUTCMinutes(), second: date.getUTCSeconds() };
}

export function formatDateFromDate(date: Date) {
  return formatDateParts(datePartsFromDate(date));
}

export function formatTimeFromDate(date: Date) {
  return formatTimeParts(timePartsFromDate(date));
}

export function formatDateTimeFromDate(date: Date) {
  return formatDateTimeParts(datePartsFromDate(date), timePartsFromDate(date));
}

/**
 * Excel 日期序列号(1900 系统) 转 Date; 只在日期/时间字段上使用。
 * 25569 是 1970-01-01 的 Excel 序列号; ExcelJS 也按 UTC 还原日期。
 */
export function excelSerialToDate(serial: number) {
  if (!Number.isFinite(serial) || serial < 1 || serial >= 2958466) {
    return null;
  }
  return new Date(Math.round((serial - 25569) * 24 * 3600 * 1000));
}

/** ISO 形态的接口值: 只取字面墙钟分量, 不做时区换算 */
function partsFromIsoText(text: string): { date: DateParts; time: TimeParts | null } | null {
  const matched = ISO_PATTERN.exec(text);
  if (!matched) {
    return null;
  }
  const date = { year: Number(matched[1]), month: Number(matched[2]), day: Number(matched[3]) };
  if (!isRealDate(date)) {
    return null;
  }
  if (matched[4] === undefined) {
    return { date, time: null };
  }
  const timeText = matched[6] === undefined ? `${matched[4]}:${matched[5]}` : `${matched[4]}:${matched[5]}:${matched[6]}`;
  const time = parseTimeText(timeText);
  return time ? { date, time } : null;
}

function isValidDateObject(value: Date) {
  return !Number.isNaN(value.getTime());
}

/** 导出展示: 接口值 -> date 文本; 无法识别返回 null, 由调用方原样输出 */
export function normalizeExportDate(value: unknown): string | null {
  if (value instanceof Date) {
    return isValidDateObject(value) ? formatDateFromDate(value) : null;
  }
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  const parsedDate = parseDateText(text);
  if (parsedDate) {
    return formatDateParts(parsedDate);
  }
  const iso = partsFromIsoText(text);
  return iso ? formatDateParts(iso.date) : null;
}

/** 导出展示: 接口值 -> time 文本; 无法识别返回 null, 由调用方原样输出 */
export function normalizeExportTime(value: unknown): string | null {
  if (value instanceof Date) {
    return isValidDateObject(value) ? formatTimeFromDate(value) : null;
  }
  if (typeof value !== "string") {
    return null;
  }
  const parsedTime = parseTimeText(value);
  if (parsedTime) {
    return formatTimeParts(parsedTime);
  }
  const iso = partsFromIsoText(value.trim());
  return iso?.time ? formatTimeParts(iso.time) : null;
}

/**
 * 导出展示: 接口值 -> datetime 文本; 无法识别返回 null, 由调用方原样输出。
 * 纯日期字符串按当天 00:00 展示, 与历史行为一致。
 */
export function normalizeExportDateTime(value: unknown): string | null {
  if (value instanceof Date) {
    return isValidDateObject(value) ? formatDateTimeFromDate(value) : null;
  }
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  const parsedDateTime = parseDateTimeText(text);
  if (parsedDateTime) {
    return formatDateTimeParts(parsedDateTime.date, parsedDateTime.time);
  }
  const iso = partsFromIsoText(text);
  if (!iso) {
    return null;
  }
  return formatDateTimeParts(iso.date, iso.time ?? { hour: 0, minute: 0, second: 0 });
}
