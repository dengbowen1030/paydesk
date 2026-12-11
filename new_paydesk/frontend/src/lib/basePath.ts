/**
 * 将环境变量 VITE_BASE_PATH（如 "/paydesk" 或 "paydesk"）规范化为 Vite base（如 "/paydesk/"）：
 * - 空值或 "/" 返回 "/"
 */
export function normalizeViteBasePath(raw?: string): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "/") return "/";
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`;
}

/**
 * 将 Vite BASE_URL（如 "/" 或 "/paydesk/"）规范化为 React Router BrowserRouter basename：
 * - 根路径 "/" 或空值返回 undefined（即默认根路由）
 * - 子路径 "/paydesk/" 或 "paydesk" 返回 "/paydesk"
 */
export function resolveRouterBasename(baseUrl?: string): string | undefined {
  if (!baseUrl) return undefined;
  const trimmed = baseUrl.trim();
  if (!trimmed || trimmed === "/") return undefined;
  const stripped = trimmed.replace(/^\/+|\/+$/g, "");
  return stripped ? `/${stripped}` : undefined;
}
