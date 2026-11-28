import { useCallback, useSyncExternalStore } from "react";

import { getTasksSnapshot, subscribeTasks } from "../core/task";

/** 只订阅指定任务, 避免预览等组件被其他任务更新带着重渲染 */
export function useTaskDetail(taskId?: string) {
  const getTaskSnapshot = useCallback(
    () => (taskId ? getTasksSnapshot().find((task) => task.id === taskId) : undefined),
    [taskId]
  );
  return useSyncExternalStore(subscribeTasks, getTaskSnapshot);
}
