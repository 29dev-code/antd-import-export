import { useCallback, useEffect, useRef, useState } from "react";

import { dismissTask } from "../core/task";

/**
 * 持有当前任务 id, 并在页面卸载时释放任务。
 * 不释放的话: 请求会继续跑, 完成后生成的 Blob 也没有人接收。
 */
export function useActiveTask() {
  const [taskId, setTaskIdState] = useState<string>();
  // 卸载 cleanup 读 ref: 必须在 setter 里同步更新, 否则 setTaskId 后立刻卸载可能读到旧值而漏 dismiss
  const taskIdRef = useRef<string | undefined>(undefined);

  const setTaskId = useCallback((next: string | undefined) => {
    taskIdRef.current = next;
    setTaskIdState(next);
  }, []);

  useEffect(
    () => () => {
      if (taskIdRef.current) {
        dismissTask(taskIdRef.current);
      }
    },
    []
  );

  return [taskId, setTaskId] as const;
}
