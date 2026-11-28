import type ExcelJS from "exceljs";

import { normalizeExportDate, normalizeExportDateTime, normalizeExportTime } from "../dateTime";
import type { FieldSchema } from "../schema";
import { joinMultiValues } from "../schema/multiValue";
import { optionLabelOf, optionLabels } from "../schema/optionMap";

/** 单格取值: 空值留空; 其余按字段类型转成 Excel 展示值 */
function cellValue(field: FieldSchema, row: Record<string, unknown>): ExcelJS.CellValue {
  const value = row[field.key];
  if (value === null || value === undefined || value === "") {
    return null;
  }

  switch (field.type) {
    case "date":
      // 无法识别的值原样输出; 不再把非法输入写成 "Invalid Date" 之类的伪造值
      return normalizeExportDate(value) ?? String(value);

    case "number":
      // number 接口值是精确十进制字符串, 一律按文本导出, 避免 Excel 转数字丢精度
      return String(value);

    case "datetime":
      // 秒非 0 时保留秒, 否则导出再导入会把秒丢掉; 规范化统一由 dateTime 模块负责
      return normalizeExportDateTime(value) ?? String(value);

    case "time":
      // 与校验规则一致: 补零, 秒为 0 时不带秒
      return normalizeExportTime(value) ?? String(value);

    case "boolean":
      return value ? field.property.true_label : field.property.false_label;

    case "single_choice": {
      return optionLabelOf(field.property.option_map, value) ?? String(value);
    }

    case "multiple_choice": {
      const optionMap = field.property.option_map;
      const values = Array.isArray(value) ? value : [value];
      return joinMultiValues(values.map((item) => optionLabelOf(optionMap, item) ?? String(item)));
    }

    case "list": {
      const items = Array.isArray(value) ? value : [value];
      const itemKey = field.property.item_key;
      // 对象数组(如供应商 {id, number, name})取指定键, 否则直接拼
      const texts = items.map((item) =>
        itemKey && typeof item === "object" && item !== null
          ? String((item as Record<string, unknown>)[itemKey] ?? "")
          : String(item)
      );
      return joinMultiValues(texts);
    }

    default:
      return value as ExcelJS.CellValue;
  }
}

/** 文本列设为 Excel 文本格式; numberAsText 时数字列也按文本写入(导出与模板共用) */
function applyTextColumnFormat(worksheet: ExcelJS.Worksheet, fieldSchemas: FieldSchema[], numberAsText = false) {
  fieldSchemas.forEach((field, index) => {
    if (field.type === "text" || (numberAsText && field.type === "number")) {
      worksheet.getColumn(index + 1).numFmt = "@";
    }
  });
}

/** 按 fieldSchemas 写表头与数据行: 列序 = 定义顺序, 不写任何隐藏列 */
export function writeExportSheet(worksheet: ExcelJS.Worksheet, data: Record<string, unknown>[], fieldSchemas: FieldSchema[]) {
  // 导出专用列标记“(仅导出)”, 避免用户编辑后重新导入却不知道不会生效
  const headers = fieldSchemas.map((field) => (field.importable === false ? `${field.title}\n(仅导出)` : field.title));
  const headerRow = worksheet.addRow(headers);
  const lineCount = Math.max(1, ...headers.map((header) => header.split("\n").length));
  headerRow.height = 20 + (lineCount - 1) * 15;
  headerRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4472C4" } };
    cell.alignment = { vertical: "middle", wrapText: true };
  });

  data.forEach((row) => {
    worksheet.addRow(fieldSchemas.map((field) => cellValue(field, row))).eachCell({ includeEmpty: true }, (cell) => {
      cell.alignment = { ...cell.alignment, wrapText: true, vertical: "top" };
    });
  });

  applyTextColumnFormat(worksheet, fieldSchemas, true);
  autoAdjustColumnWidths(worksheet);
}

/** 表头里的填写要求: 写在列名下面, 导入仍按第一行解析 */
function fieldHint(field: FieldSchema): string {
  const lines = [field.property.required ? "必填" : "可选"];

  switch (field.type) {
    case "text":
      lines.push(`最长 ${field.property.max_length} 个字符`);
      break;
    case "number":
      lines.push(`最多 ${field.property.precision} 位小数`);
      if (field.property.max_digits !== undefined) {
        lines.push(`整数最多 ${field.property.max_digits - field.property.precision} 位`);
      }
      if (field.property.min_value !== undefined) lines.push(`最小 ${field.property.min_value}`);
      if (field.property.max_value !== undefined) lines.push(`最大 ${field.property.max_value}`);
      break;
    case "boolean":
      lines.push(`填 ${field.property.true_label} 或 ${field.property.false_label}`);
      break;
    case "date":
      lines.push("格式 YYYY-MM-DD");
      break;
    case "time":
      lines.push("格式 HH:mm, 可带秒");
      break;
    case "datetime":
      lines.push("格式 YYYY-MM-DD HH:mm, 可带秒");
      break;
    case "list":
      lines.push(`多个值用分号分隔(中英文均可), 最多 ${field.property.list_max_length} 个`);
      break;
    case "single_choice":
      lines.push(`填其一: ${optionLabels(field.property.option_map).join(" / ")}`);
      break;
    case "multiple_choice":
      lines.push(`可多选, 分号分隔(中英文均可): ${optionLabels(field.property.option_map).join(" / ")}`);
      break;
  }

  // 空单元格会填入默认值, 模板里把默认值写出来
  const defaultText = cellValue(field, { [field.key]: field.property.default_value });
  lines.push(`默认值: ${defaultText === null || defaultText === undefined || defaultText === "" ? "空" : defaultText}`);

  return lines.join("\n");
}

/** 按 fieldSchemas 写导入模板: 列名 + 每列的填写要求写在同一个表头单元格里, 不写示例行 */
export function writeImportTemplateSheet(worksheet: ExcelJS.Worksheet, fieldSchemas: FieldSchema[]) {
  const headers = fieldSchemas.map((field) => `${field.title}\n\n${fieldHint(field)}`);
  const headerRow = worksheet.addRow(headers);
  const lineCount = Math.max(1, ...headers.map((header) => header.split("\n").length));
  headerRow.height = 20 + (lineCount - 1) * 15;
  headerRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4472C4" } };
    cell.alignment = { vertical: "top", wrapText: true };
  });

  // number 列也设文本格式: 长数字(如订单号)在 Excel 里按数字存会丢精度, 模板必须提前约束
  applyTextColumnFormat(worksheet, fieldSchemas, true);
  autoAdjustColumnWidths(worksheet);
}

/** 列宽只需要近似值: 表头 + 前 200 行足够, 避免大数据量导出时扫描全部单元格 */
const WIDTH_SAMPLE_ROW_COUNT = 200;

/** 自动调整列宽(支持多行文本) */
export function autoAdjustColumnWidths(worksheet: ExcelJS.Worksheet, minWidth: number = 20, maxWidth: number = 60) {
  const maxColumnWidths: number[] = [];
  const STANDARD_CHAR_WIDTH = 7; // 标准 Excel 字符宽度
  const STANDARD_FONT_SIZE = 11;

  const lastSampleRow = Math.min(worksheet.rowCount, WIDTH_SAMPLE_ROW_COUNT + 1);
  for (let rowNumber = 1; rowNumber <= lastSampleRow; rowNumber++) {
    worksheet.getRow(rowNumber).eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const columnIndex = colNumber - 1;
      const cellText = cell.text;
      const fontSize = cell.font?.size || STANDARD_FONT_SIZE;
      const paddingFactor = 0.8 + (fontSize / STANDARD_FONT_SIZE) * 0.4;

      const lines = cellText.split("\n");
      let maxLineWidth = 0;

      for (const line of lines) {
        let lineWidth = 0;
        for (const char of line) {
          const code = char.charCodeAt(0);
          // CJK 字符按 2 个宽度算, 其他按 1 个
          lineWidth += code > 255 || (code >= 0xff00 && code <= 0xffef) ? 2 : 1;
        }
        maxLineWidth = Math.max(maxLineWidth, lineWidth);
      }

      const cellWidth = maxLineWidth * STANDARD_CHAR_WIDTH * (fontSize / STANDARD_FONT_SIZE) * paddingFactor;
      if (!maxColumnWidths[columnIndex] || cellWidth > maxColumnWidths[columnIndex]) {
        maxColumnWidths[columnIndex] = cellWidth;
      }
    });
  }

  maxColumnWidths.forEach((width, index) => {
    const excelWidth = width / STANDARD_CHAR_WIDTH;
    worksheet.getColumn(index + 1).width = Math.min(Math.max(excelWidth, minWidth), maxWidth);
  });
}
