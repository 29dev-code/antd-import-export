import { FileOutlined, UploadOutlined } from "@ant-design/icons";
import { App as AntdApp, Button, Space, Tooltip } from "antd";
import React, { useMemo, useRef, useState } from "react";

import { useActiveTask } from "../react/useActiveTask";

import ImportCheckContent from "./ImportCheckContent";
import type { ImportCheckMessages } from "./ImportCheckContent";
import ImportPreviewModal from "./ImportPreviewModal";
import { parseImportBatchResult } from "./importBatchResult";
import { describeHttpFailure, httpResponseData } from "../core/httpError";
import { MAX_IMPORT_FILE_SIZE } from "../core/limits";
import {
  ImportPauseError,
  dismissTask,
  enqueueImport,
  setImportRowValidation,
  updateImportRowData,
} from "../core/task";
import type { ImportRowErrorBody } from "../core/types";
import { downloadImportTemplate, parseImportFile } from "../core/excel/runtime";
import { toEditorText } from "../core/excel/importEditor";
import type { ImportRow } from "../core/excel/importRow";
import { buildImportPayload, validateImportValues } from "../core/excel/importRow";
import type { FieldSchema } from "../core/schema";
import { importableFields } from "../core/schema";
import { validateField } from "../core/schema/validate";

/**
 * 暂停时的提示文案: 优先后端返回的 detail / 响应体首个错误, 其次按 HTTP 状态分类, 最后用错误自身的 message。
 * 只决定文案, 不影响语义 —— 任何抛出的异常都会暂停整个任务。
 */
function describeImportError(error: unknown) {
  const responseData = httpResponseData(error);
  if (responseData && typeof responseData === "object") {
    const body = responseData as Record<string, unknown>;
    if (typeof body.detail === "string") {
      return body.detail;
    }
    const firstEntry = Object.entries(body)[0];
    if (firstEntry) {
      const message = Array.isArray(firstEntry[1]) ? firstEntry[1][0] : firstEntry[1];
      return String(message);
    }
  }

  return (
    describeHttpFailure(error, "导入", "任务已暂停") ??
    (error instanceof Error && error.message ? error.message : "导入失败, 任务已暂停")
  );
}

export interface ImportButtonProps {
  title: string;
  fieldSchemas: FieldSchema[];
  /** 导入按钮文案, 默认「导入」; 模板按钮文案固定 */
  buttonText?: string;
  /** 每批提交的行数: 默认 20; 小于 1/非数字回落到 20, 超过 200 按 200 */
  batchSize?: number;
  /** 提交一批待导入的行, 返回等长的逐行结果; 空对象表示成功 */
  importRows: (rows: Record<string, unknown>[]) => Promise<ImportRowErrorBody[]>;
  /**
   * 解析完成、打开预览前触发, 拿到解析并校验过的只读行, 可用于校验/埋点。
   * 抛错即中止; 返回值会被忽略, 不支持通过返回值替换或过滤预览数据。
   */
  beforeImport?: (rows: readonly ImportRow[]) => void | Promise<void>;
  /** 导入任务结束(成功/失败/取消)时回调一次; 用 onModalClose 刷新时可以不传 */
  afterImport?: () => void;
  /** 弹窗关闭后触发, 任务结束(成功/失败/取消)或中途关闭都会触发 */
  onModalClose?: () => void;
}

const ImportButton: React.FC<ImportButtonProps> = ({
  title,
  fieldSchemas,
  buttonText = "导入",
  batchSize = 20,
  importRows,
  beforeImport,
  afterImport,
  onModalClose,
}) => {
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);
  const [previewRows, setPreviewRows] = useState<ImportRow[]>([]);
  const [activeTaskId, setActiveTaskId] = useActiveTask();
  const [previewSessionKey, setPreviewSessionKey] = useState<string>("empty");
  const [parseLoading, setParseLoading] = useState<boolean>(false);
  const [templateLoading, setTemplateLoading] = useState<boolean>(false);
  const [includedKeys, setIncludedKeys] = useState<string[]>([]);
  const { modal, message } = AntdApp.useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importSchema = useMemo(() => importableFields(fieldSchemas), [fieldSchemas]);
  const importFieldKeys = useMemo(() => new Set(importSchema.map((field) => field.key)), [importSchema]);
  const openFilePicker = () => fileInputRef.current?.click();

  const showCheckModal = (messages: ImportCheckMessages, modalTitle?: string) => {
    modal.warning({
      title: modalTitle ?? (messages.missingTitles.length > 0 ? "文件表头不完整" : "文件检查未通过"),
      width: 480,
      content: <ImportCheckContent {...messages} />,
      okCancel: true,
      okText: "重新选择文件",
      cancelText: "关闭",
      closable: true,
      onOk: openFilePicker,
    });
  };

  const handleFile = async (file: File) => {
    if (file.size > MAX_IMPORT_FILE_SIZE) {
      message.error("文件大小超过 20MB, 请拆分后再导入");
      return;
    }

    setActiveTaskId(undefined);
    setIncludedKeys([]);
    setParseLoading(true);
    try {
      const {
        headerMessages,
        missingColumns,
        formulaMessages,
        unknownColumns,
        rows: parsedRows,
        includedKeys: parsedIncludedKeys,
      } = await parseImportFile(file, fieldSchemas);

      if (formulaMessages.length > 0) {
        showCheckModal(
          {
            missingTitles: [],
            headerMessages: formulaMessages,
          },
          "文件里的公式还没有计算结果"
        );
        return;
      }

      if (headerMessages.length > 0 || missingColumns.length > 0) {
        showCheckModal({
          missingTitles: missingColumns,
          headerMessages,
        });
        return;
      }

      if (unknownColumns.length > 0) {
        showCheckModal(
          {
            missingTitles: [],
            headerMessages: [
              "文件包含未识别的列, 请删除或修正这些列后重新导入:",
              ...unknownColumns.map(({ column, title }) => `${column} 列: ${title}`),
            ],
          },
          "文件包含未识别的列"
        );
        return;
      }

      if (parsedRows.length === 0) {
        message.error("文件里没有数据行");
        return;
      }

      // 打开预览之前先交给调用方判断(只读行); 抛错即中止。返回值会被忽略, 不支持替换/过滤预览数据
      try {
        const ignoredReturn = (await beforeImport?.(parsedRows)) as unknown;
        // TS 下返回其它值会编译报错; JS 调用方可能仍在返回数组, 这里打印一次告警避免过滤逻辑静默失效
        if (ignoredReturn !== undefined) {
          console.warn("beforeImport 的返回值已被忽略: 不支持通过返回值替换/过滤预览数据, 需要中止请抛错");
        }
      } catch (error) {
        message.error(error instanceof Error ? error.message : "导入已取消");
        return;
      }

      setIncludedKeys(parsedIncludedKeys);
      setPreviewSessionKey(`${file.name}-${Date.now()}`);
      setPreviewRows(parsedRows);
      setPreviewOpen(true);
    } catch (error) {
      console.error(`导入文件解析失败: ${error}`);
      message.error("导入文件解析失败, 请确认上传的是 Excel 文件");
    } finally {
      setParseLoading(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setTemplateLoading(true);
    try {
      await downloadImportTemplate(importSchema, `${title}导入模板`);
    } catch (error) {
      console.error(`模板下载失败: ${error}`);
      message.error("模板下载失败");
    } finally {
      setTemplateLoading(false);
    }
  };

  const handleConfirm = async () => {
    const previewImportRows = previewRows;
    if (previewImportRows.length === 0) {
      message.error("没有可导入的数据");
      return;
    }
    if (previewImportRows.every((row) => Object.keys(row.errors).length > 0)) {
      message.error("所有行都有校验错误, 请先修正后再导入");
      return;
    }

    const taskRows = previewImportRows.map((row, index) => ({ ...row, taskIndex: index }));
    setPreviewRows(taskRows);

    const importTaskId = enqueueImport({
      title: `${title}导入`,
      rows: taskRows,
      fieldSchemas: importSchema,
      includedKeys,
      batchSize,
      importRows: async (sourceRows) => {
        try {
          const payloads = sourceRows.map((sourceRow) => buildImportPayload(sourceRow, importSchema, includedKeys));
          const results = await importRows(payloads);
          if (results.length !== sourceRows.length) {
            throw new ImportPauseError("导入接口返回结果数量不正确, 任务已暂停");
          }
          return results.map((result) => parseImportBatchResult(result, importFieldKeys));
        } catch (error) {
          if (error instanceof ImportPauseError) {
            throw error;
          }
          // 任何异常都暂停整个任务, 由用户修正后继续; 不猜测是哪一行失败
          throw new ImportPauseError(describeImportError(error));
        }
      },
      onFinished: afterImport,
    });
    setActiveTaskId(importTaskId);
  };

  const handleChangeCell = (row: ImportRow, field: FieldSchema, value: unknown) => {
    // 缺列不会渲染, 这里只做防御: 缺列字段不允许进入提交数据
    if (!includedKeys.includes(field.key)) {
      return;
    }

    const text = toEditorText(field, value);
    const result = validateField(text.trim() === "" ? null : text, field);

    setPreviewRows((rows) =>
      rows.map((item) => {
        if (item.key !== row.key) {
          return item;
        }

        const errors = { ...item.errors };
        if (result.validateSuccess) {
          delete errors[field.key];
        } else {
          errors[field.key] = result.validateMessage;
        }

        return {
          ...item,
          values: { ...item.values, [field.key]: value },
          errors,
        };
      })
    );
  };

  const handleSaveCell = (row: ImportRow, field: FieldSchema, value: unknown) => {
    if (!includedKeys.includes(field.key)) {
      return;
    }

    const result = validateImportValues({ ...row.values, [field.key]: value }, importSchema, includedKeys, "editor");
    const nextRow: ImportRow = {
      ...row,
      // 保留行上已有的非 included 字段, included 字段用规范化后的编辑器值
      values: { ...row.values, ...result.values },
      errors: result.errors,
    };
    setPreviewRows((rows) => rows.map((item) => (item.key === row.key ? nextRow : item)));

    if (activeTaskId && row.taskIndex !== undefined) {
      // 后端字段错误保留到重新提交拿到新结果; 编辑时不清空, 避免错误信息凭空消失
      setImportRowValidation(activeTaskId, row.taskIndex, result.errors);
      updateImportRowData(activeTaskId, row.taskIndex, nextRow);
    }
  };

  const handleDeleteRow = (row: ImportRow) => {
    setPreviewRows((rows) => rows.filter((item) => item.key !== row.key));
  };

  const handleClosePreview = () => {
    // 任务结束后才允许关闭, 关闭时释放任务快照和行数据
    if (activeTaskId) {
      dismissTask(activeTaskId);
    }
    setPreviewOpen(false);
    setActiveTaskId(undefined);
    setPreviewRows([]);
    setIncludedKeys([]);
    onModalClose?.();
  };

  return (
    <>
      <Space.Compact block>
        <Tooltip title="Excel 导入">
          <Button
            type="default"
            icon={<UploadOutlined />}
            loading={parseLoading}
            disabled={parseLoading}
            onClick={openFilePicker}
          >
            {buttonText}
          </Button>
        </Tooltip>
        <Tooltip title="Excel 导入模板">
          <Button type="default" icon={<FileOutlined />} loading={templateLoading} onClick={handleDownloadTemplate}>
            下载模板
          </Button>
        </Tooltip>
      </Space.Compact>

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx"
        style={{ display: "none" }}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) {
            handleFile(file);
          }
        }}
      />

      <ImportPreviewModal
        key={previewSessionKey}
        open={previewOpen}
        title={title}
        fieldSchemas={importSchema}
        rows={previewRows}
        taskId={activeTaskId}
        includedKeys={includedKeys}
        onChangeCell={handleChangeCell}
        onSaveCell={handleSaveCell}
        onDelete={handleDeleteRow}
        onConfirm={handleConfirm}
        onClose={handleClosePreview}
      />
    </>
  );
};

export default ImportButton;
