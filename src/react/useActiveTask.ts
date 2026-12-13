import { useCallback, useEffect, useState } from "react";

import { createTaskSlot } from "../core/task/slot";

/**
 * 组件对当前任务的唯一持有位: 换 id 或卸载时自动释放上一个任务。
 * 不释放的话: 请求会继续跑, 完成后生成的 Blob 也没有人接收。
 */
export function useActiveTask() {
  // 槽位同步记录当前任务 id: 换 id 后立刻卸载也能读到最新值, 不会漏释放
  const [slot] = useState(createTaskSlot);
  const [taskId, setTaskIdState] = useState<string>();

  const setTaskId = useCallback(
    (next: string | undefined) => {
      setTaskIdState(slot.hold(next));
    },
    [slot]
  );

  useEffect(() => () => slot.dispose(), [slot]);

  return [taskId, setTaskId] as const;
}
