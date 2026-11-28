import { DownloadOutlined } from "@ant-design/icons";
import { App as AntdApp, Button, Tooltip } from "antd";
import React, { useEffect, useRef, useState } from "react";

import ExportTaskModal from "./ExportTaskModal";
import { makeExportFileName } from "../core/excel/exportFile";
import { useActiveTask } from "../react/useActiveTask";
import type { FieldSchema } from "../core/schema";
import { enqueueExport } from "../core/task";
import type { PagedData } from "../core/types";

export interface ExportButtonProps {
  title: string;
  fieldSchemas: FieldSchema[];
  /** 按钮文案, 默认「导出」 */
  buttonText?: string;
  disabled?: boolean;
  /** 拉取一页待导出的数据; 分页参数由包传入, 筛选条件在这里合并 */
  exportRows: (params: Record<string, unknown>) => Promise<PagedData<object>>;
  /** 创建任务前触发, 可做二次确认或自定义校验; 抛错则中止, 不创建任务 */
  beforeExport?: () => void | Promise<void>;
  /** 导出任务结束(成功/失败/取消)时回调一次 */
  afterExport?: () => void;
  /** 弹窗关闭后触发: 任务结束(成功/失败/取消)关闭, 或任务被外部清空时 */
  onModalClose?: () => void;
}

const ExportButton: React.FC<ExportButtonProps> = ({
  title,
  fieldSchemas,
  buttonText = "导出",
  disabled,
  exportRows,
  beforeExport,
  afterExport,
  onModalClose,
}) => {
  const { message } = AntdApp.useApp();
  const [taskId, setTaskId] = useActiveTask();
  const [creating, setCreating] = useState(false);
  /** 同步锁: state 更新是异步的, 连点时只靠 creating 拦不住 */
  const creatingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleExport = async () => {
    if (creatingRef.current) {
      return;
    }
    creatingRef.current = true;
    setCreating(true);

    try {
      await beforeExport?.();
      // 异步等待期间组件已卸载: 不再创建任务, 否则会变成没有弹窗接收的孤儿任务
      if (!mountedRef.current) {
        return;
      }
      setTaskId(
        enqueueExport({
          title: `${title}导出`,
          fileName: makeExportFileName(title),
          fieldSchemas,
          exportRows,
          onFinished: afterExport,
        })
      );
    } catch (error) {
      if (mountedRef.current) {
        message.error(error instanceof Error ? error.message : "导出已取消");
      }
    } finally {
      creatingRef.current = false;
      if (mountedRef.current) {
        setCreating(false);
      }
    }
  };

  return (
    <>
      <Tooltip title="导出 Excel">
        <Button
          type="default"
          icon={<DownloadOutlined />}
          loading={creating}
          disabled={disabled || creating || Boolean(taskId)}
          onClick={handleExport}
        >
          {buttonText}
        </Button>
      </Tooltip>
      {taskId ? (
        <ExportTaskModal
          taskId={taskId}
          onClose={() => {
            setTaskId(undefined);
            onModalClose?.();
          }}
        />
      ) : null}
    </>
  );
};

export default ExportButton;
