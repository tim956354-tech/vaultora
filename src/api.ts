import { QueryClient } from "@tanstack/react-query";
export const qc = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 5000 } },
});
export class HttpError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  if (import.meta.env.MODE === "pages") {
    const { request } = await import("./demo/request");
    return (await request(path, body, method)) as T;
  }
  const form = body instanceof FormData;
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "x-app": "1",
      ...(form ? {} : { "content-type": "application/json" }),
    },
    body: form ? body : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({ error: "Try again shortly" }));
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith("auth/") && path !== "me")
      qc.setQueryData(["me"], null);
    throw new HttpError(data.error || "Please try again later", r.status);
  }
  return data;
}
export function toast(message: string) {
  window.dispatchEvent(new CustomEvent("notice", { detail: message }));
}
export function problem(e: unknown) {
  toast(e instanceof Error ? e.message : "Try again");
}
export function refresh() {
  return qc.invalidateQueries();
}
export async function logout() {
  await api("logout", {});
  qc.clear();
  location.replace("/");
}
export type User = { id: number; name: string; email: string; role: string };
