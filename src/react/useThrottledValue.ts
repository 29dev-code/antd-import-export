import { useEffect, useRef, useState } from "react";

/** 值最多每 wait 毫秒更新一次; 用于进度这类高频刷新场景 */
export function useThrottledValue<Value>(value: Value, wait: number): Value {
  const [throttledValue, setThrottledValue] = useState(value);
  const latestValueRef = useRef(value);
  const lastUpdatedAtRef = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // 在 effect 里记录最新值, 避免渲染期写 ref; 排队中的定时器到点读到的仍是这个值
    latestValueRef.current = value;
    const elapsed = Date.now() - lastUpdatedAtRef.current;

    // 已过窗口期: 立刻更新, 保证首个值和最终状态都不滞后
    if (elapsed >= wait) {
      lastUpdatedAtRef.current = Date.now();
      setThrottledValue(value);
      return;
    }

    // 窗口期内只排一次, 到点取最新值, 避免把中间态推到 UI
    if (timeoutRef.current !== null) {
      return;
    }
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      lastUpdatedAtRef.current = Date.now();
      setThrottledValue(latestValueRef.current);
    }, wait - elapsed);
  }, [value, wait]);

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
      }
    },
    []
  );

  return throttledValue;
}
