import type { TaskItem, TaskSample } from "./types";

/** 采样只保留最近 15 秒内的点且最多 20 个: 用近期速度估算剩余时间, 不被任务开始阶段的慢速拖住 */
export function appendSample(previousSamples: TaskSample[], processed: number): TaskSample[] {
  const now = Date.now();
  const samples = [...previousSamples, { time: now, processed }]
    .filter((sample) => now - sample.time <= 15000)
    .slice(-20);

  return samples;
}

/**
 * 剩余时间估算: 采样只保留最近 15 秒内的点且最多 20 个, 取首尾两点算近期速度, 再按剩余行数外推.
 * 任务刚起步、采样不足或速度算不出来时返回 null, 调用方显示"计算中".
 */
export function getTaskRemainingSeconds(task: TaskItem) {
  if (task.status !== "running" || task.total <= 0) {
    return null;
  }

  // 校验失败待修复的行本轮不会再处理, 估算剩余时间时要扣掉
  const remainingCount = Math.max(0, task.total - (task.validationFailedCount ?? 0) - task.processed);
  if (remainingCount === 0) {
    return 0;
  }

  if (task.samples.length < 2) {
    return null;
  }

  const firstSample = task.samples[0];
  const lastSample = task.samples[task.samples.length - 1];
  const elapsedSeconds = (lastSample.time - firstSample.time) / 1000;
  const processedDelta = lastSample.processed - firstSample.processed;

  if (elapsedSeconds <= 0 || processedDelta <= 0) {
    return null;
  }

  return remainingCount / (processedDelta / elapsedSeconds);
}

/**
 * 导入任务的完成数只看成功导入的行; 失败/跳过/校验失败都不算完成。
 * 导出任务没有 successCount, 返回已处理(已导出)行数。
 */
export function getTaskCompletedCount(task: TaskItem) {
  if (task.type !== "import") {
    return task.processed;
  }
  if (task.successCount !== undefined) {
    return task.successCount;
  }
  return task.rowStates?.filter((row) => row.status === "completed").length ?? task.processed;
}

function getTaskPercent(task: TaskItem) {
  if (task.total <= 0) {
    return 0;
  }
  return Math.min(100, (getTaskCompletedCount(task) / task.total) * 100);
}

/** 显示用百分比: 未完成时直接截断, 不四舍五入成 100% */
export function getTaskDisplayPercent(task: TaskItem) {
  // 生成文件阶段数据已经拉完, 进度直接满格, 避免百分比从 99.x 突然跳到 100
  if (task.finalizing) {
    return 100;
  }
  const percent = getTaskPercent(task);
  if (percent >= 100) {
    return 100;
  }
  return Math.trunc(percent * 10) / 10;
}

/** 百分比展示固定一位小数; 传入值已经截断, 这里不会再发生进位 */
export function formatTaskPercent(percent: number) {
  return `${(Math.trunc(percent * 10) / 10).toFixed(1)}%`;
}

/** 剩余时间转中文文案; null 表示采样点还不够, 算不出速度 */
export function formatTaskRemainingSeconds(remainingSeconds: number | null) {
  if (remainingSeconds === null) {
    return "计算中...";
  }

  const totalSeconds = Math.ceil(remainingSeconds);
  if (totalSeconds < 60) {
    return `约 ${totalSeconds} 秒`;
  }

  return `约 ${Math.floor(totalSeconds / 60)} 分 ${totalSeconds % 60} 秒`;
}
