import type ExcelJS from "exceljs";

import { excelSerialToDate, formatDateFromDate, formatDateTimeFromDate, formatTimeFromDate } from "../dateTime";
import type { FieldSchema } from "../schema";

import { toRawEditorValue } from "./importEditor";
import { validateImportValues } from "./importRow";
import type { ImportRow } from "./importRow";

/** ExcelJS 的动态加载方从已加载的模块传入, 避免静态 import 进主包 */
type ExcelValueType = (typeof import("exceljs"))["ValueType"];

export interface UnknownColumn {
  /** Excel 列字母, 如 A/B/AA */
  column: string;
  /** 表头第一行文本 */
  title: string;
}

/** 同一表头出现在多列: 无法判断该用哪一列, 整份文件拒绝 */
interface DuplicateHeader {
  title: string;
  /** Excel 列字母, 如 A/C/AA */
  columns: string[];
}

export interface ImportParseResult {
  /** 文件级问题: 多个工作表、没有工作表等, 出现即整份文件不可导入 */
  headerMessages: string[];
  /** 缺少的必填列表头 */
  missingColumns: string[];
  /** 公式没有缓存结果: 无法取值, 需要用户用 Excel 打开并保存 */
  formulaMessages: string[];
  /** 表头存在但不在字段定义里的列; 出现即整份文件不可导入 */
  unknownColumns: UnknownColumn[];
  /** 解析后的唯一数据源；表格编辑、提交 payload、任务快照都使用这一份 */
  rows: ImportRow[];
  /**
   * 文件里实际存在的列(fieldSchemas.key)。
   * 未包含的列不会提交给后端; 更新时表示不修改该字段, 预览里也不展示该列。
   */
  includedKeys: string[];
}

/** 公式缓存结果可能是错误值, 如 { error: "#DIV/0!" } */
function isFormulaErrorResult(result: unknown): result is { error: unknown } {
  return result !== null && typeof result === "object" && "error" in result;
}

/** 公式错误结果转成行级错误文案; 非公式或正常结果返回 null */
function readFormulaError(cell: ExcelJS.Cell, valueType: ExcelValueType): string | null {
  if (cell.type !== valueType.Formula || !isFormulaErrorResult(cell.result)) {
    return null;
  }
  return `公式计算结果错误: ${String(cell.result.error)}`;
}

/** text 字段遇到日期/时间单元格时不能可靠还原原始文本, 直接报错 */
function readTextDateError(
  cell: ExcelJS.Cell,
  fieldType: FieldSchema["type"],
  valueType: ExcelValueType
): string | null {
  if (fieldType !== "text") {
    return null;
  }
  const isDateCell =
    cell.type === valueType.Date || (cell.type === valueType.Formula && cell.result instanceof Date);
  return isDateCell ? "text 字段不支持日期/时间格式的单元格, 请将单元格设为文本格式" : null;
}

/** 单元格转文本: 空值返回 null; 日期/时间统一补零为 YYYY-MM-DD、HH:mm[:ss] 或 YYYY-MM-DD HH:mm[:ss] */
function readCellText(cell: ExcelJS.Cell, fieldType: FieldSchema["type"], valueType: ExcelValueType): string | null {
  const textToNull = (text: string) => (text.trim() === "" ? null : text.trim());
  const isDateTimeField = fieldType === "datetime";
  const isTimeField = fieldType === "time";
  const isDateLikeField = fieldType === "date" || isDateTimeField || isTimeField;
  // 时间列的 Date 值只取时分秒, 日期部分对用户没有意义
  const formatDateLike = (date: Date) => {
    if (isTimeField) {
      return formatTimeFromDate(date);
    }
    if (isDateTimeField) {
      return formatDateTimeFromDate(date);
    }
    return formatDateFromDate(date);
  };

  // 合并单元格在 parseWorksheet 入口已整体拒绝; 这里兜底, 避免读到空主单元格的 Merge 值时抛 TypeError
  if (cell.type === valueType.Merge) {
    return null;
  }

  if (cell.type === valueType.Null) {
    return null;
  }

  if (cell.type === valueType.Date) {
    return formatDateLike(cell.value as Date);
  }

  if (cell.type === valueType.Formula) {
    if (cell.result === null || cell.result === undefined || isFormulaErrorResult(cell.result)) {
      return null;
    }
    // 公式缓存结果可能是 Date, 直接 String() 会得到不可导入的日期字符串
    if (cell.result instanceof Date) {
      return formatDateLike(cell.result);
    }
    // 日期/时间列里没有日期格式的公式结果/数字, 按 Excel 日期序列号转换
    if (isDateLikeField && typeof cell.result === "number") {
      const date = excelSerialToDate(cell.result);
      if (date) {
        return formatDateLike(date);
      }
    }
    return textToNull(String(cell.result));
  }

  if (cell.type === valueType.Number) {
    // 日期/时间列里没有日期格式的数字, 也按 Excel 日期序列号处理
    if (isDateLikeField && typeof cell.value === "number") {
      const date = excelSerialToDate(cell.value);
      if (date) {
        return formatDateLike(date);
      }
    }
    return textToNull(String(cell.value));
  }

  return textToNull(cell.text);
}

/** 表头按 fieldSchemas.title 对齐; 未识别的列与重复表头单独返回, 由调用方阻断导入 */
function matchHeaderColumns(worksheet: ExcelJS.Worksheet, fieldSchemas: FieldSchema[]) {
  const fieldByTitle = new Map(fieldSchemas.map((field) => [field.title, field]));
  const fieldsByColumn: (FieldSchema | null)[] = [];
  const unknownColumns: UnknownColumn[] = [];
  const columnsByTitle = new Map<string, string[]>();

  for (let colNumber = 1; colNumber <= worksheet.columnCount; colNumber++) {
    // 列名与填写要求都写在表头同一个单元格的文本里, 解析只取第一行
    const headerText = worksheet.getRow(1).getCell(colNumber).text;
    const title = headerText.split("\n")[0].trim();
    const matchedField = fieldByTitle.get(title) ?? null;
    // 导出专用列(importable: false)按字段属性识别, 不依赖表头里的 (仅导出) 文字
    const field = matchedField && matchedField.importable === false ? null : matchedField;
    fieldsByColumn[colNumber - 1] = field;

    // 空表头通常是格式残留(可能把 columnCount 撑得很大), 不取列字母, 也不参与未知列/重复判断
    if (title === "") {
      continue;
    }

    const columnLetter = worksheet.getColumn(colNumber).letter;

    // 已匹配到 importable:false 的字段: 该列只导出不导入, 整体忽略, 不参与未知列/重复判断
    if (matchedField && matchedField.importable === false) {
      continue;
    }

    // 同一表头出现在多列时无法判断该取哪一列, 必须整份拒绝, 否则会静默覆盖数据
    const existingLetters = columnsByTitle.get(title);
    if (existingLetters) {
      existingLetters.push(columnLetter);
    } else {
      columnsByTitle.set(title, [columnLetter]);
    }

    if (!field) {
      unknownColumns.push({ column: columnLetter, title });
    }
  }

  const duplicateHeaders: DuplicateHeader[] = [];
  columnsByTitle.forEach((letters, title) => {
    if (letters.length > 1) {
      duplicateHeaders.push({ title, columns: letters });
    }
  });

  return { fieldsByColumn, unknownColumns, duplicateHeaders };
}

/** 重复表头的文件级提示: 列出前 3 组列名及列字母 */
function describeDuplicateHeaders(duplicateHeaders: DuplicateHeader[]) {
  const groups = duplicateHeaders
    .slice(0, 3)
    .map(({ title, columns }) => `${title}（${columns.map((column) => `${column} 列`).join("、")}）`)
    .join("；");
  const suffix = duplicateHeaders.length > 3 ? ` 等 ${duplicateHeaders.length} 组` : "";
  return `文件表头重复：${groups}${suffix}，请修改表头后重新导入`;
}

/** 解析并校验一张工作表: 表头错整份拒绝, 行错写进对应行的 errors */
export function parseWorksheet(
  worksheet: ExcelJS.Worksheet,
  fieldSchemas: FieldSchema[],
  valueType: ExcelValueType
): ImportParseResult {
  const headerMessages: string[] = [];
  const missingColumns: string[] = [];
  const formulaMessages: string[] = [];
  const rows: ImportRow[] = [];
  let formulaMessageCount = 0;

  // 合并单元格的取值语义不可靠: 非主单元格会读到主单元格文本(产生重复行), 空主单元格还会抛错, 统一阻断
  if (worksheet.hasMerges) {
    const mergedRanges = worksheet.model.merges;
    const shownRanges = mergedRanges.slice(0, 3).join("、");
    const rangeSuffix = mergedRanges.length > 3 ? ` 等 ${mergedRanges.length} 处` : "";
    headerMessages.push(`文件包含合并单元格（${shownRanges}${rangeSuffix}），暂不支持合并单元格，请取消合并后重新导入`);
    return { headerMessages, missingColumns, formulaMessages, unknownColumns: [], rows, includedKeys: [] };
  }

  const { fieldsByColumn, unknownColumns, duplicateHeaders } = matchHeaderColumns(worksheet, fieldSchemas);
  const includedFields = fieldsByColumn.filter((field): field is FieldSchema => field !== null);
  const includedKeys = includedFields.map((field) => field.key);
  const matchedKeys = new Set(includedKeys);

  if (duplicateHeaders.length > 0) {
    headerMessages.push(describeDuplicateHeaders(duplicateHeaders));
  }

  // 必填列必须存在; 可选列缺失时表示不修改该字段
  fieldSchemas.forEach((field) => {
    if (field.importable === false) {
      return;
    }
    if (field.property.required && !matchedKeys.has(field.key)) {
      missingColumns.push(field.title);
    }
  });

  if (duplicateHeaders.length > 0 || missingColumns.length > 0) {
    return { headerMessages, missingColumns, formulaMessages, unknownColumns, rows, includedKeys };
  }

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;

    const rowValues: Record<string, string | null> = {};
    const cellErrors: Record<string, string> = {};
    fieldsByColumn.forEach((field, colIndex) => {
      if (!field) {
        return;
      }
      const cell = row.getCell(colIndex + 1);
      const formulaError = readFormulaError(cell, valueType);
      const textDateError = readTextDateError(cell, field.type, valueType);
      if (formulaError) {
        rowValues[field.key] = null;
        cellErrors[field.key] = formulaError;
        return;
      }
      if (textDateError) {
        rowValues[field.key] = null;
        cellErrors[field.key] = textDateError;
        return;
      }
      rowValues[field.key] = readCellText(cell, field.type, valueType);
    });

    // 公式单元格只有公式、没有缓存结果时无法取值, 明确提示用户用 Excel 打开并保存
    fieldsByColumn.forEach((field, colIndex) => {
      if (!field) {
        return;
      }
      const cell = row.getCell(colIndex + 1);
      if (cell.type === valueType.Formula && (cell.result === null || cell.result === undefined)) {
        formulaMessageCount += 1;
        if (formulaMessages.length < 20) {
          formulaMessages.push(`第 ${rowNumber} 行 [${field.title}] 是公式且没有保存计算结果, 请用 Excel 打开并保存后再导入`);
        }
      }
    });

    // 整行空白: 多半是模板留下的空行, 直接跳过
    // 公式错误单元格的文本为空, 但要保留下来给用户提示, 不能当作空行
    if (Object.values(rowValues).every((value) => value === null) && Object.keys(cellErrors).length === 0) return;

    const validated = validateImportValues(rowValues, fieldSchemas, includedKeys, "parse");
    // 公式错误/text 日期错误不参与默认值和普通校验, 直接覆盖成行级错误
    fieldSchemas.forEach((field) => {
      const error = cellErrors[field.key];
      if (!error) {
        return;
      }
      validated.values[field.key] = toRawEditorValue(field, rowValues[field.key] ?? null);
      validated.errors[field.key] = error;
    });
    rows.push({ key: String(rows.length), rowNumber, values: validated.values, errors: validated.errors });
  });

  if (formulaMessageCount > formulaMessages.length) {
    formulaMessages.push(`还有 ${formulaMessageCount - formulaMessages.length} 个公式单元格没有保存计算结果`);
  }

  return { headerMessages, missingColumns, formulaMessages, unknownColumns, rows, includedKeys };
}
