import type { ExportRuntime, ImportRuntime, TaskItem, TaskState } from "./types";

let state: TaskState = { tasks: [] };
const listeners = new Set<() => void>();
export const exportRuntimes = new Map<string, ExportRuntime>();
export const importRuntimes = new Map<string, ImportRuntime>();
export const controllers = new Map<string, AbortController>();

function emitTasks() {
  state = { ...state };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 供框架层订阅任务变化; store 本身不依赖 React */
export function subscribeTasks(listener: () => void) {
  return subscribe(listener);
}

/** 供框架层读取当前任务快照; 没有变化时返回同一引用 */
export function getTasksSnapshot() {
  return state.tasks;
}

export function makeTaskId() {
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function findTask(taskId: string) {
  return state.tasks.find((task) => task.id === taskId);
}

export function updateTask(taskId: string, patch: Partial<TaskItem>) {
  let foundTask = false;
  const tasks = state.tasks.map((task) => {
    if (task.id !== taskId) {
      return task;
    }
    foundTask = true;
    return { ...task, ...patch };
  });

  if (!foundTask) {
    return;
  }

  state = { ...state, tasks };
  emitTasks();
}

/** 新增任务并通知订阅者 */
export function addTask(task: TaskItem) {
  state = { ...state, tasks: [...state.tasks, task] };
  emitTasks();
}

/** 移除任务并通知订阅者 */
export function removeTask(taskId: string) {
  state = { ...state, tasks: state.tasks.filter((item) => item.id !== taskId) };
  emitTasks();
}

/** 清空所有任务与在途请求 */
export function resetStore() {
  controllers.forEach((controller) => controller.abort());
  controllers.clear();
  exportRuntimes.clear();
  importRuntimes.clear();
  state = { tasks: [] };
  emitTasks();
}
