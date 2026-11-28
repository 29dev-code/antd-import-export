/**
 * HTTP 错误的最小形状, 不绑定具体请求库:
 * - axios / 多数 fetch 封装: `response.status` + `response.data`
 * - 直接抛出的自定义错误: `status` / `statusCode` + `data`
 * 认不出的错误由调用方按普通异常处理。
 */
export interface HttpErrorShape {
  isAxiosError?: boolean;
  response?: { status?: number; data?: unknown };
  status?: number;
  statusCode?: number;
  data?: unknown;
}

/** HTTP 失败的大类; 具体文案由调用方决定 */
export type HttpFailureKind = "network" | "unauthorized" | "forbidden" | "notFound" | "badRequest" | "server" | "unknown";

/** 是否像一次 HTTP 请求失败: 带状态码, 或请求库明确标记过 */
export function isHttpError(error: unknown): error is HttpErrorShape {
  if (error === null || typeof error !== "object") {
    return false;
  }

  const candidate = error as HttpErrorShape;
  return (
    candidate.isAxiosError === true ||
    candidate.response !== undefined ||
    typeof candidate.status === "number" ||
    typeof candidate.statusCode === "number"
  );
}

/** 取 HTTP 状态码; 网络中断这类没有响应的错误返回 undefined */
export function httpStatusOf(error: unknown): number | undefined {
  const candidate = error as HttpErrorShape | null;
  const status = candidate?.response?.status ?? candidate?.status ?? candidate?.statusCode;
  return typeof status === "number" ? status : undefined;
}

/** 取响应体, 用于展示后端返回的具体错误 */
export function httpResponseData(error: unknown): unknown {
  const candidate = error as HttpErrorShape | null;
  return candidate?.response?.data ?? candidate?.data;
}

/**
 * 把错误归成 HTTP 大类, 供各调用方拼自己的文案。
 * 返回 undefined 表示不是 HTTP 失败, 调用方应按普通异常处理。
 */
export function classifyHttpFailure(error: unknown): HttpFailureKind | undefined {
  if (!isHttpError(error)) {
    return undefined;
  }

  const status = httpStatusOf(error);
  if (status === undefined) {
    return "network";
  }
  if (status === 401) {
    return "unauthorized";
  }
  if (status === 403) {
    return "forbidden";
  }
  if (status === 404) {
    return "notFound";
  }
  if (status === 400) {
    return "badRequest";
  }
  if (status >= 500) {
    return "server";
  }
  return "unknown";
}

/**
 * HTTP 失败的提示文案; 不是 HTTP 失败时返回 undefined, 由调用方兜底。
 * `direction` 用于区分导入/导出, `tail` 是业务侧的动作说明。
 */
export function describeHttpFailure(error: unknown, direction: "导入" | "导出", tail: string) {
  const failure = classifyHttpFailure(error);
  if (failure === undefined) {
    return undefined;
  }

  switch (failure) {
    case "network":
      return `网络异常, ${tail}`;
    case "unauthorized":
      return `登录已过期, ${tail}`;
    case "forbidden":
      return `没有${direction}权限, ${tail}`;
    case "notFound":
      return `${direction}接口不存在, ${tail}`;
    case "badRequest":
      return `${direction}参数错误, ${tail}`;
    case "server":
      return `服务器错误, ${tail}`;
    default:
      return `${direction}失败`;
  }
}
