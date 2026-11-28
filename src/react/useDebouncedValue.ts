import { useEffect, useState } from "react";

/** 值停止变化 wait 毫秒后才更新; 用于搜索框这类输入场景 */
export function useDebouncedValue<Value>(value: Value, wait: number): Value {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), wait);
    return () => clearTimeout(timer);
  }, [value, wait]);

  return debouncedValue;
}
