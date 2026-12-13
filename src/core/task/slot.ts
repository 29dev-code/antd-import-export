import { dismissTask } from "./index";

/**
 * 组件对任务的唯一持有位。
 *
 * 不变量: 任务只在被某个槽位持有时存在 —— 换 id、置空、卸载都先 dismiss 旧任务,
 * 因此不存在"失去引用"的任务, 使用方也不需要任何全局清理接口。
 */
export interface TaskSlot {
  /** 当前持有的任务 id */
  readonly current: string | undefined;
  /** 接管任务 id(undefined 表示放弃当前任务); 旧任务会被释放, 同 id 幂等 */
  hold(taskId: string | undefined): string | undefined;
  /** 销毁槽位(组件卸载): 释放当前任务; 可重复调用 */
  dispose(): void;
}

export function createTaskSlot(): TaskSlot {
  let current: string | undefined;

  return {
    get current() {
      return current;
    },
    hold(taskId) {
      if (taskId === current) {
        return current;
      }
      const previous = current;
      current = taskId;
      if (previous !== undefined) {
        dismissTask(previous);
      }
      return current;
    },
    dispose() {
      const previous = current;
      current = undefined;
      if (previous !== undefined) {
        dismissTask(previous);
      }
    },
  };
}
