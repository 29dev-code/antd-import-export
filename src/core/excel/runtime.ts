import FileSaver from "file-saver";

import type { FieldSchema } from "../schema";
import type { ImportParseResult } from "./parseSheet";
import { parseWorksheet } from "./parseSheet";
import { writeExportSheet, writeImportTemplateSheet } from "./worksheet";

/** xlsx 的 MIME, Blob 与 saveAs 用 */
const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** 统一按 .xlsx 下载; 文件名由调用方拼好 */
export function saveWorkbook(blob: Blob, fileName: string) {
  FileSaver.saveAs(blob, `${fileName}.xlsx`);
}

type ExcelJSModule = typeof import("exceljs");

let exceljsPromise: Promise<ExcelJSModule> | undefined;

/**
 * ExcelJS 只在第一次导入/导出时按需加载, 不进入主包。
 * 动态 import 本身会先让出主线程, 浏览器得以把 loading 状态画出来。
 */
function loadExceljs(): Promise<ExcelJSModule> {
  exceljsPromise ??= import("exceljs").then(
    (module) => {
      // exceljs 是 CJS 包: 打包器给的命名空间带 default, 直接引用源码模块对象时没有
      const interop = module as unknown as { default?: ExcelJSModule };
      return interop.default ?? module;
    },
    (error) => {
      // 加载失败不能留在缓存里, 否则本次会话内再也恢复不了
      exceljsPromise = undefined;
      throw error;
    }
  );
  return exceljsPromise;
}

/** 后台标签页 rAF 会被暂停, 用定时器兜底 */
const NEXT_PAINT_FALLBACK_MS = 50;

/**
 * 让浏览器先渲染一帧再开始同步计算。
 * ExcelJS 的 xlsx.load / writeBuffer 内部整段同步执行, 没有让出的机会,
 * 不先等一下, 调用方设置的 loading 状态要等计算结束才会显示出来。
 */
export function nextPaint(): Promise<void> {
  return new Promise<void>((resolve) => {
    let finished = false;

    const finish = () => {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(fallbackTimer);
      resolve();
    };

    const fallbackTimer = setTimeout(finish, NEXT_PAINT_FALLBACK_MS);

    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (!finished) {
          setTimeout(finish, 0);
        }
      });
    }
  });
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException("任务已取消", "AbortError");
  }
}

/** 导出: 生成 xlsx 内容, 由调用方决定何时下载 */
export async function buildExportBlob(
  data: object[],
  fieldSchemas: FieldSchema[],
  signal?: AbortSignal
): Promise<Blob> {
  const ExcelJS = await loadExceljs();
  throwIfAborted(signal);
  await nextPaint();

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Sheet");
  writeExportSheet(worksheet, data as Record<string, unknown>[], fieldSchemas);
  const buffer = await workbook.xlsx.writeBuffer();

  throwIfAborted(signal);
  return new Blob([buffer as unknown as ArrayBuffer], { type: XLSX_CONTENT_TYPE });
}

/** 导出: 把列表数据渲染成 Excel 并下载 */
export async function exportExcel(data: object[], fieldSchemas: FieldSchema[], fileName: string) {
  const blob = await buildExportBlob(data, fieldSchemas);
  saveWorkbook(blob, fileName);
}

/** 导入模板: 列名与填写要求写在表头单元格里, 不写示例行 */
export async function downloadImportTemplate(fieldSchemas: FieldSchema[], fileName: string) {
  const ExcelJS = await loadExceljs();
  await nextPaint();

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("导入模板");
  writeImportTemplateSheet(worksheet, fieldSchemas);
  const buffer = await workbook.xlsx.writeBuffer();

  saveWorkbook(new Blob([buffer as unknown as ArrayBuffer], { type: XLSX_CONTENT_TYPE }), fileName);
}

/** 导入: 解析并按字段定义校验 Excel, 返回可提交的数据与逐行问题 */
export async function parseImportFile(file: File, fieldSchemas: FieldSchema[]): Promise<ImportParseResult> {
  const ExcelJS = await loadExceljs();
  const buffer = await file.arrayBuffer();
  await nextPaint();

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  if (workbook.worksheets.length > 1) {
    return {
      headerMessages: ["文件包含多个工作表, 只支持单个工作表, 请删除其他工作表后再导入"],
      missingColumns: [],
      formulaMessages: [],
      unknownColumns: [],
      rows: [],
      includedKeys: [],
    };
  }

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    return {
      headerMessages: ["文件里没有工作表"],
      missingColumns: [],
      formulaMessages: [],
      unknownColumns: [],
      rows: [],
      includedKeys: [],
    };
  }

  return parseWorksheet(worksheet, fieldSchemas, ExcelJS.ValueType);
}
