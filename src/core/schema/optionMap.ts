/**
 * 选项映射方向: **key = 接口内部值(唯一), value = Excel/界面展示文案**。
 * 两个方向的查找集中在这里, 避免各模块各写一套反查逻辑。
 */

/** 接口内部值 -> 展示文案; 未命中返回 undefined */
export function optionLabelOf(optionMap: Record<string, string>, value: unknown): string | undefined {
  if (typeof value !== "string" || !Object.prototype.hasOwnProperty.call(optionMap, value)) {
    return undefined;
  }
  return optionMap[value];
}

/** 展示文案 -> 接口内部值; 文案重复时取对象属性顺序里的第一个(配置应保证文案唯一) */
export function optionValueOf(optionMap: Record<string, string>, label: string): string | undefined {
  const entry = Object.entries(optionMap).find(([, mappedLabel]) => mappedLabel === label);
  return entry?.[0];
}

/** 展示文案列表(按对象属性顺序; 整数形 key 会按数值升序) */
export function optionLabels(optionMap: Record<string, string>): string[] {
  return Object.values(optionMap);
}
