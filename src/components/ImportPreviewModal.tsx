import { DeleteOutlined } from "@ant-design/icons";
import type { TableColumnsType } from "antd";
import { App as AntdApp, Button, Flex, Input, Modal, Popover, Progress, Select, Table, Tag, Typography } from "antd";
import React, { useEffect, useMemo, useRef, useState } from "react";

import EditableImportCell from "./EditableImportCell";
import type { DataStatusKey, ImportStatusKey } from "./importPreviewStatus";
import {
  dataStatusMeta,
  getDataStatusKey,
  getImportStatusKey,
  getRemainingTimeText,
  getTaskMeta,
  getTaskProgressStatus,
  importStatusMeta,
} from "./importPreviewStatus";
import type { ImportRow } from "../core/excel/importRow";
import type { TaskItem } from "../core/task";
import {
  cancelTask,
  continueTask,
  deleteImportRows,
  formatTaskPercent,
  getTaskDisplayPercent,
  getTaskRemainingSeconds,
  getTaskCompletedCount,
  pauseTask,
} from "../core/task";
import type { FieldSchema } from "../core/schema";
import { useDebouncedValue } from "../react/useDebouncedValue";
import { useTaskDetail } from "../react/useTaskDetail";
import { useThrottledValue } from "../react/useThrottledValue";

/** 暂停可能在途批次瞬间结束; 让「暂停中」至少可见一段时间, 避免按钮闪成「继续导入」 */
const PAUSE_FEEDBACK_MIN_MS = 400;

interface ImportPreviewModalProps {
  open: boolean;
  title: string;
  fieldSchemas: FieldSchema[];
  rows: ImportRow[];
  taskId?: string;
  /** 文件里实际存在的列; 预览只展示这些列, 缺列不渲染也不提交 */
  includedKeys: string[];
  onChangeCell: (row: ImportRow, field: FieldSchema, value: unknown) => void;
  onSaveCell: (row: ImportRow, field: FieldSchema, value: unknown) => void;
  onDelete: (row: ImportRow) => void;
  onConfirm: () => void;
  onClose: () => void;
}

const ImportPreviewModal: React.FC<ImportPreviewModalProps> = ({
  open,
  title,
  fieldSchemas,
  rows,
  taskId,
  includedKeys,
  onChangeCell,
  onSaveCell,
  onDelete,
  onConfirm,
  onClose,
}) => {
  const [dataStatusFilter, setDataStatusFilter] = useState<DataStatusKey | "all">("all");
  const [importStatusFilter, setImportStatusFilter] = useState<ImportStatusKey | "all">("all");
  const [keyword, setKeyword] = useState<string>("");
  const [pauseFeedback, setPauseFeedback] = useState(false);
  const pauseFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword, 300);
  const resetFilters = () => {
    setDataStatusFilter("all");
    setImportStatusFilter("all");
    setKeyword("");
  };
  const liveTask = useTaskDetail(taskId);
  const { modal } = AntdApp.useApp();
  useEffect(() => {
    return () => {
      if (pauseFeedbackTimerRef.current !== null) {
        clearTimeout(pauseFeedbackTimerRef.current);
      }
    };
  }, []);

  // 切换任务时重置, 避免上一个任务的暂停反馈带到新任务
  useEffect(() => {
    setPauseFeedback(false);
    if (pauseFeedbackTimerRef.current !== null) {
      clearTimeout(pauseFeedbackTimerRef.current);
      pauseFeedbackTimerRef.current = null;
    }
  }, [taskId]);

  // 批次异常自动暂停时弹一次提示; 同一任务同一原因只提示一次
  const exceptionNotifiedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!liveTask) {
      return;
    }
    if (liveTask.status === "running") {
      exceptionNotifiedRef.current = null;
      return;
    }
    if (liveTask.status !== "paused" || liveTask.pauseReason !== "batch-exception") {
      return;
    }
    const key = `${liveTask.id}:${liveTask.errorMessage}`;
    if (exceptionNotifiedRef.current === key) {
      return;
    }
    exceptionNotifiedRef.current = key;
    modal.warning({ title: `${title}导入任务已暂停`, content: liveTask.errorMessage, okText: "知道了" });
  }, [liveTask, modal, title]);

  // 任务被清除时保留最后一次快照, 进度条不会突然消失;
  // 用 ref + effect 记录, 避免在渲染期 setState 触发额外一轮渲染
  const lastTaskRef = useRef<TaskItem>(undefined);
  useEffect(() => {
    if (liveTask) {
      lastTaskRef.current = liveTask;
    }
  }, [liveTask]);
  const includedKeySet = useMemo(() => new Set(includedKeys), [includedKeys]);
  const visibleFields = fieldSchemas.filter((schemaField) => includedKeySet.has(schemaField.key));

  const lastTask = lastTaskRef.current;
  const task = liveTask ?? (lastTask?.id === taskId ? lastTask : undefined);
  const taskMeta = task ? getTaskMeta(task) : undefined;
  // 有任务且未结束时, 弹窗不能关闭, 必须继续或取消
  const taskLocked = Boolean(task && task.status !== "completed" && task.status !== "failed" && task.status !== "canceled");
  const remainingSeconds = useThrottledValue(
    task?.status === "running" ? getTaskRemainingSeconds(task) : null,
    1000
  );
  const remainingTimeText = task ? getRemainingTimeText(task, remainingSeconds) : null;

  const rowState = (record: ImportRow) => (record.taskIndex === undefined ? undefined : task?.rowStates?.[record.taskIndex]);

  const canRetry = Boolean(liveTask && (liveTask.status === "failed" || liveTask.status === "paused"));
  const canEditRecord = (record: ImportRow) => {
    if (!taskId) {
      return true;
    }
    const status = rowState(record)?.status;
    if (canRetry && (status === "queued" || status === "failed")) {
      return true;
    }
    // 开导入时被跳过的校验失败行, 暂停/失败后仍可修复再补进任务
    return canRetry && record.taskIndex === undefined && Object.keys(record.errors).length > 0;
  };
  const canDeleteRecord = (record: ImportRow) => {
    if (!taskId) {
      return true;
    }
    if (liveTask?.status !== "paused") {
      return false;
    }
    const status = rowState(record)?.status;
    return status === "queued" || status === "failed";
  };

  const dataStatusOptions = useMemo(
    () =>
      (["valid", "invalid"] as DataStatusKey[]).map((value) => ({
        value,
        label: dataStatusMeta[value].label,
      })),
    []
  );
  const importStatusOptions = useMemo(
    () =>
      (["pending", "running", "completed", "failed", "canceled"] as ImportStatusKey[]).map((value) => ({
        value,
        label: importStatusMeta[value].label,
      })),
    []
  );

  // 导入进行中禁用筛选, 避免高频进度刷新期间扫描 2 万行造成卡顿
  const filterDisabled = task?.status === "running";
  const activeKeyword = filterDisabled ? "" : debouncedKeyword;
  const effectiveDataStatusFilter =
    !filterDisabled && dataStatusFilter !== "all" && dataStatusOptions.some((option) => option.value === dataStatusFilter)
      ? dataStatusFilter
      : "all";
  const effectiveImportStatusFilter =
    !filterDisabled && importStatusFilter !== "all" && importStatusOptions.some((option) => option.value === importStatusFilter)
      ? importStatusFilter
      : "all";
  const hasDataOrKeywordFilter = effectiveDataStatusFilter !== "all" || activeKeyword.trim() !== "";
  const hasImportStatusFilter = effectiveImportStatusFilter !== "all";
  const hasFilter = hasDataOrKeywordFilter || hasImportStatusFilter;

  // 搜索/数据状态筛选与任务进度无关, 不跟随 100ms 的进度刷新反复扫描 2 万行
  const filteredByDataRows = useMemo(() => {
    if (!hasDataOrKeywordFilter) {
      return rows;
    }

    const normalizedKeyword = activeKeyword.trim().toLowerCase();
    return rows.filter((record) => {
      if (effectiveDataStatusFilter !== "all" && getDataStatusKey(record) !== effectiveDataStatusFilter) {
        return false;
      }
      if (!normalizedKeyword) {
        return true;
      }
      return Object.values(record.values).some((value) => {
        const text = Array.isArray(value) ? value.join(" ") : String(value ?? "");
        return text.toLowerCase().includes(normalizedKeyword);
      });
    });
  }, [rows, effectiveDataStatusFilter, activeKeyword, hasDataOrKeywordFilter]);

  // 按导入状态筛选依赖行状态; 筛选中时限流到 300ms, 避免每 100ms 重扫
  const filterTask = useThrottledValue(task, 300);
  const importStatusTask = hasImportStatusFilter ? filterTask : undefined;
  const visibleRows = useMemo(() => {
    if (!hasImportStatusFilter) {
      // 进度刷新时只切片触发可见行状态更新, 不重新扫描筛选条件
      return taskId && task ? filteredByDataRows.slice() : filteredByDataRows;
    }

    return filteredByDataRows.filter(
      (record) => getImportStatusKey(record, taskId, importStatusTask) === effectiveImportStatusFilter
    );
  }, [filteredByDataRows, effectiveImportStatusFilter, hasImportStatusFilter, importStatusTask, task, taskId]);

  const renderDataErrorContent = (record: ImportRow) => {
    const errors = Object.entries(record.errors);
    return (
      <Flex vertical gap={4} style={{ maxWidth: 320 }}>
        {errors.map(([key, message]) => {
          const fieldTitle = fieldSchemas.find((field) => field.key === key)?.title ?? key;
          return (
            <Typography.Text key={key}>
              <Typography.Text strong={true}>{fieldTitle}</Typography.Text>: {message}
            </Typography.Text>
          );
        })}
      </Flex>
    );
  };

  const renderDataStatus = (record: ImportRow) => {
    const key = getDataStatusKey(record);
    const meta = dataStatusMeta[key];
    if (key === "invalid") {
      return (
        <Popover trigger="hover" placement="topRight" title="错误信息" content={renderDataErrorContent(record)}>
          <Tag color={meta.color}>{meta.label}</Tag>
        </Popover>
      );
    }
    return <Tag color={meta.color}>{meta.label}</Tag>;
  };

  const renderErrorContent = (record: ImportRow) => {
    const state = rowState(record);
    const fieldErrors = state?.fieldErrors ?? [];
    const messageLines = state?.message ? state.message.split("\n").filter(Boolean) : [];

    if (fieldErrors.length === 0) {
      if (messageLines.length === 0) {
        return <Typography.Text>导入失败</Typography.Text>;
      }
      return (
        <Flex vertical gap={2}>
          {messageLines.map((message, index) => (
            <Typography.Text key={index}>{message}</Typography.Text>
          ))}
        </Flex>
      );
    }

    const errorsByFieldTitle = new Map<string, string[]>();
    fieldErrors.forEach((item) => {
      const [key, errorMessage] = Object.entries(item)[0] ?? [];
      const fieldTitle = fieldSchemas.find((field) => field.key === key)?.title ?? "错误";
      const messages = errorsByFieldTitle.get(fieldTitle) ?? [];
      messages.push(errorMessage);
      errorsByFieldTitle.set(fieldTitle, messages);
    });

    const entries = [...errorsByFieldTitle.entries()];
    const visibleEntries = entries.slice(0, 3);
    const hiddenCount = entries.length - visibleEntries.length;

    return (
      <Flex vertical gap={8} style={{ maxWidth: 360 }}>
        {messageLines.length > 0 ? (
          <Flex vertical gap={2}>
            {messageLines.map((message, index) => (
              <Typography.Text key={index}>{message}</Typography.Text>
            ))}
          </Flex>
        ) : null}
        {visibleEntries.map(([fieldTitle, messages]) => (
          <Flex vertical gap={2} key={fieldTitle}>
            <Typography.Text strong={true}>{fieldTitle}</Typography.Text>
            {messages.map((errorMessage, index) => (
              <Typography.Text key={index}>• {errorMessage}</Typography.Text>
            ))}
          </Flex>
        ))}
        {hiddenCount > 0 ? <Typography.Text type="secondary">还有 {hiddenCount} 个字段错误</Typography.Text> : null}
      </Flex>
    );
  };

  const renderImportStatus = (record: ImportRow) => {
    const key = getImportStatusKey(record, taskId, task);
    const meta = importStatusMeta[key];
    if (key === "failed") {
      const state = rowState(record);
      const messageCount = state?.message ? state.message.split("\n").length : 0;
      const errorMessageCount = (state?.fieldErrors?.length ?? 0) + messageCount;
      const label = errorMessageCount > 0 ? `导入失败(${errorMessageCount})` : meta.label;
      return (
        <Popover trigger="hover" placement="topRight" title="错误信息" content={renderErrorContent(record)}>
          <Tag color={meta.color}>{label}</Tag>
        </Popover>
      );
    }
    return <Tag color={meta.color}>{meta.label}</Tag>;
  };

  const renderActions = (record: ImportRow) => (
    <Button
      type="primary"
      danger={true}
      size="small"
      disabled={!canDeleteRecord(record)}
      icon={<DeleteOutlined />}
      onClick={() => {
        onDelete(record);
        if (liveTask && record.taskIndex !== undefined) {
          deleteImportRows(liveTask.id, [record.taskIndex]);
        }
      }}
    >
      删除
    </Button>
  );

  const columns: TableColumnsType<ImportRow> = [
    {
      key: "rowNumber",
      title: "行号",
      dataIndex: "rowNumber",
      width: 60,
      fixed: "left",
    },
    ...visibleFields.map((field) => ({
      key: field.key,
      title: field.title,
      dataIndex: field.key,
      width: 160,
      render: (_value: unknown, record: ImportRow) => (
        <EditableImportCell
          field={field}
          record={record}
          disabled={!canEditRecord(record)}
          onChange={(value) => onChangeCell(record, field, value)}
          onSave={(value) => onSaveCell(record, field, value)}
        />
      ),
    })),
    {
      key: "dataStatus",
      title: "数据状态",
      width: 100,
      fixed: "right",
      render: (_value, record) => renderDataStatus(record),
    },
    {
      key: "importStatus",
      title: "导入状态",
      width: 110,
      fixed: "right",
      render: (_value, record) => renderImportStatus(record),
    },
    {
      key: "action",
      title: "操作",
      width: 80,
      fixed: "right",
      render: (_value, record) => renderActions(record),
    },
  ];

  const tableWidth = Math.max(1200, 60 + visibleFields.length * 160 + 100 + 110 + 80);
  const percent = task && task.total > 0 ? getTaskDisplayPercent(task) : 0;
  const importFailedCount = task?.failureCount ?? task?.failures?.length ?? 0;
  // 导入过程中每 100ms 刷新一次; rows 不变, 计数缓存住, 避免重复扫描 2 万行
  const invalidRowCount = useMemo(
    () => rows.reduce((count, row) => count + (Object.keys(row.errors).length > 0 ? 1 : 0), 0),
    [rows]
  );
  const validationFailedCount = task?.validationFailedCount ?? invalidRowCount;
  const allRowsInvalid = rows.length > 0 && invalidRowCount === rows.length;

  const handlePause = (id: string) => {
    setPauseFeedback(true);
    if (pauseFeedbackTimerRef.current !== null) {
      clearTimeout(pauseFeedbackTimerRef.current);
    }
    pauseFeedbackTimerRef.current = setTimeout(() => {
      pauseFeedbackTimerRef.current = null;
      setPauseFeedback(false);
    }, PAUSE_FEEDBACK_MIN_MS);
    pauseTask(id);
  };

  const renderFooter = () => {
    if (!taskId) {
      return (
        <Flex justify="space-between" align="center" gap={8} wrap={true}>
          <span>
            {rows.length > 0 && invalidRowCount > 0 ? (
              <Typography.Text type={allRowsInvalid ? "danger" : "secondary"}>
                {allRowsInvalid ? "全部行校验失败, 请先修正后再导入" : `有 ${invalidRowCount} 行校验失败, 不会导入`}
              </Typography.Text>
            ) : null}
          </span>
          <Flex gap={8}>
            <Button onClick={onClose}>取消</Button>
            <Button
              type="primary"
              disabled={rows.length === 0 || allRowsInvalid}
              onClick={() => {
                resetFilters();
                onConfirm();
              }}
            >
              开始导入
            </Button>
          </Flex>
        </Flex>
      );
    }

    if (!liveTask || !task) {
      return (
        <Flex justify="flex-end">
          <Button onClick={onClose}>关闭</Button>
        </Flex>
      );
    }

    const isActive = task.status === "running";
    const isPaused = task.status === "paused";

    // 暂停反馈至少保留 400ms; 任务已经 paused 时也先显示「暂停中」, 防止按钮瞬间跳变
    if (pauseFeedback && (isActive || isPaused)) {
      return (
        <Flex justify="flex-end" gap={8}>
          <Button danger={true} loading={task.canceling} disabled={task.canceling} onClick={() => cancelTask(task.id)}>
            {task.canceling ? "取消中" : "取消任务"}
          </Button>
          <Button loading={true} disabled={true}>
            暂停中
          </Button>
        </Flex>
      );
    }

    return (
      <Flex justify="flex-end" gap={8}>
        {isActive ? (
          <>
            <Button danger={true} loading={task.canceling} disabled={task.canceling} onClick={() => cancelTask(task.id)}>
              {task.canceling ? "取消中" : "取消任务"}
            </Button>
            <Button loading={task.pausing} disabled={task.canceling} onClick={() => handlePause(task.id)}>
              {task.pausing ? "暂停中" : "暂停"}
            </Button>
          </>
        ) : null}
        {isPaused ? (
          <>
            <Button danger={true} onClick={() => cancelTask(task.id)}>
              取消任务
            </Button>
            <Button
              type="primary"
              onClick={() => {
                resetFilters();
                continueTask(task.id);
              }}
            >
              继续导入
            </Button>
          </>
        ) : null}
        {!isActive && !isPaused ? (
          <Button type="primary" onClick={onClose}>
            关闭
          </Button>
        ) : null}
      </Flex>
    );
  };

  return (
    <>
      <Modal
        title={taskId ? `${title}导入` : `${title}导入预览`}
        open={open}
        width="min(1400px, 96vw)"
        mask={{ closable: false }}
        closable={false}
        keyboard={false}
        onCancel={() => {
          if (!taskLocked) {
            onClose();
          }
        }}
        footer={renderFooter()}
      >
        {task && taskMeta ? (
          <Flex vertical gap={4} style={{ marginBottom: 12 }}>
            <Flex justify="space-between" align="center">
              <Typography.Text type="secondary">
                已导入 {getTaskCompletedCount(task).toLocaleString()} / 总数 {task.total.toLocaleString()}
              </Typography.Text>
              <Flex align="center" gap={8}>
                {remainingTimeText ? <Typography.Text type="secondary">{remainingTimeText}</Typography.Text> : null}
                {validationFailedCount > 0 ? <Tag color="error">校验失败 {validationFailedCount} 条</Tag> : null}
                {importFailedCount > 0 ? <Tag color="error">导入失败 {importFailedCount} 条</Tag> : null}
                <Tag color={taskMeta.color}>{taskMeta.label}</Tag>
              </Flex>
            </Flex>
            <Progress
              percent={percent}
              format={() => formatTaskPercent(percent)}
              status={getTaskProgressStatus(task)}
              size="small"
            />
          </Flex>
        ) : !taskId ? (
          <Flex vertical gap={4} style={{ marginBottom: 12 }}>
            <Flex justify="space-between" align="center">
              <Typography.Text type="secondary">总数 {rows.length.toLocaleString()}</Typography.Text>
              <Flex align="center" gap={8}>
                {validationFailedCount > 0 ? <Tag color="error">校验失败 {validationFailedCount} 条</Tag> : null}
                <Tag>待导入</Tag>
              </Flex>
            </Flex>
            <Progress percent={0} format={() => "0.0%"} size="small" />
          </Flex>
        ) : null}

        <Flex justify="space-between" align="center" gap={8} wrap={true} style={{ marginBottom: 8 }}>
          <Flex align="center" gap={8} wrap={true}>
            <Input
              allowClear={true}
              disabled={filterDisabled}
              placeholder="搜索所有字段"
              value={filterDisabled ? "" : keyword}
              style={{ width: 260 }}
              onChange={(event) => {
                setKeyword(event.target.value);
              }}
            />
            <Select
              allowClear={true}
              disabled={filterDisabled}
              placeholder="数据状态"
              value={effectiveDataStatusFilter === "all" ? undefined : effectiveDataStatusFilter}
              options={dataStatusOptions}
              style={{ width: 140 }}
              onChange={(value: DataStatusKey | undefined) => {
                setDataStatusFilter(value ?? "all");
              }}
            />
            <Select
              allowClear={true}
              disabled={filterDisabled}
              placeholder="导入状态"
              value={effectiveImportStatusFilter === "all" ? undefined : effectiveImportStatusFilter}
              options={importStatusOptions}
              style={{ width: 140 }}
              onChange={(value: ImportStatusKey | undefined) => {
                setImportStatusFilter(value ?? "all");
              }}
            />
          </Flex>
          {hasFilter ? <Typography.Text type="secondary">筛选出 {visibleRows.length} 条</Typography.Text> : null}
        </Flex>

        <Table<ImportRow>
          rowKey="key"
          size="middle"
          tableLayout="fixed"
          virtual={true}
          columns={columns}
          dataSource={visibleRows}
          pagination={false}
          scroll={{ x: tableWidth, y: 520 }}
          locale={{ emptyText: hasFilter ? "没有符合条件的行" : undefined }}
        />
      </Modal>
    </>
  );
};

export default ImportPreviewModal;
