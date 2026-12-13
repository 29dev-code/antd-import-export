import { App as AntdApp, Button, Flex, Modal, Progress, Tag, Typography } from "antd";
import React, { useEffect, useRef } from "react";

import type { TaskItem } from "../core/task";
import {
  cancelTask,
  downloadTask,
  formatTaskPercent,
  getTaskDisplayPercent,
  getTaskCompletedCount,
} from "../core/task";
import { useTaskDetail } from "../react/useTaskDetail";

export interface ExportTaskModalProps {
  taskId: string;
  onClose: () => void;
}

function getExportStatusText(task: TaskItem) {
  if (task.canceling) {
    return "正在取消";
  }
  if (task.finalizing) {
    return "正在生成文件";
  }

  switch (task.status) {
    case "running":
      return "进行中";
    case "paused":
      return "已暂停";
    case "completed":
      return "已完成";
    case "failed":
      return "失败";
    case "canceled":
      return "已取消";
  }
}

function getExportStatusColor(task: TaskItem) {
  if (task.canceling) {
    return "warning";
  }
  if (task.finalizing) {
    return "processing";
  }

  switch (task.status) {
    case "running":
      return "processing";
    case "paused":
      return "warning";
    case "completed":
      return "success";
    case "failed":
      return "error";
    case "canceled":
      return "warning";
  }
}

function getExportProgressStatus(task: TaskItem) {
  switch (task.status) {
    case "failed":
      return "exception";
    case "completed":
      return "success";
    default:
      return "normal";
  }
}

const ExportTaskModal: React.FC<ExportTaskModalProps> = ({ taskId, onClose }) => {
  const task = useTaskDetail(taskId);
  const { message } = AntdApp.useApp();

  // 任务被持有者释放(组件卸载/槽位换 id)时弹窗会直接 return null, 不会触发 onCancel;
  // 通知父组件清掉 taskId, 避免按钮因 taskId 残留而被永久禁用。
  // 用 ref 守卫, 防止 StrictMode 下挂载 effect 执行两次导致 onModalClose 被调两次。
  const notifiedMissingRef = useRef(false);
  useEffect(() => {
    if (task) {
      notifiedMissingRef.current = false;
      return;
    }
    if (!notifiedMissingRef.current) {
      notifiedMissingRef.current = true;
      onClose();
    }
  }, [task, onClose]);

  if (!task) {
    return null;
  }

  const isTerminal = task.status === "completed" || task.status === "failed" || task.status === "canceled";
  const percent = getTaskDisplayPercent(task);

  const handleClose = () => {
    // 只通知持有者收起弹窗; 任务由持有者的槽位统一释放, 这里不重复 dismiss
    onClose();
  };

  const handleDownload = () => {
    if (!downloadTask(task.id)) {
      message.error("文件不存在");
    }
  };

  const statusText = getExportStatusText(task);

  return (
    <Modal
      title={task.title}
      open={true}
      mask={{ closable: false }}
      closable={isTerminal}
      keyboard={isTerminal}
      onCancel={() => {
        if (isTerminal) {
          handleClose();
        }
      }}
      footer={
        isTerminal ? (
          <Flex justify="flex-end" gap={8}>
            {task.status === "completed" ? <Button onClick={handleDownload}>重新下载</Button> : null}
            <Button type="primary" onClick={handleClose}>
              关闭
            </Button>
          </Flex>
        ) : (
          <Flex justify="flex-end">
            {/* 生成文件阶段主线程被 ExcelJS 占满, 取消无法即时生效, 因此直接禁用按钮(不改文案) */}
            <Button
              danger={true}
              loading={task.canceling}
              disabled={task.canceling || task.finalizing}
              onClick={() => cancelTask(task.id)}
            >
              {task.canceling ? "取消中" : "取消任务"}
            </Button>
          </Flex>
        )
      }
    >
      <Flex vertical gap={12}>
        <Flex justify="space-between" align="center" gap={12}>
          <Typography.Text type="secondary">
            已导出 {getTaskCompletedCount(task).toLocaleString()} / 总数 {task.total > 0 ? task.total.toLocaleString() : "--"}
          </Typography.Text>
          <Tag color={getExportStatusColor(task)}>{statusText}</Tag>
        </Flex>
        <Progress
          percent={percent}
          format={() => formatTaskPercent(percent)}
          status={getExportProgressStatus(task)}
          size="small"
        />
        {/* 生成/取消状态已经在上方标签里显示, 这里只说错误 */}
        {task.errorMessage ? <Typography.Text type="danger">{task.errorMessage}</Typography.Text> : null}
      </Flex>
    </Modal>
  );
};

export default ExportTaskModal;
