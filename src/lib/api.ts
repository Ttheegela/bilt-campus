// API client. Web uses the same origin as the page; the phone (Expo Go) uses EXPO_PUBLIC_API_URL. Whether Bilt
// member data is live or recorded is decided by that server, never by a token in the app bundle.
import { Platform } from "react-native";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

const BASE = Platform.OS === "web" ? "" : (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8888");

/** Public files (partner images) live next to the web app; the phone loads them from the API host. */
export const imageUrl = (path: string) => (path.startsWith("http") ? path : BASE + path);

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(base: string, path: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(base + path, {
      ...init,
      signal: ctrl.signal,
      credentials: "include",
      headers: { "content-type": "application/json", ...(init.headers ?? {}) },
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`);
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

export const get = <T>(path: string) => request<T>(BASE, path);

export const post = <T>(path: string, body: unknown, timeoutMs?: number) => request<T>(BASE, path, { method: "POST", body: JSON.stringify(body) }, timeoutMs);
export const del = <T>(path: string) => request<T>(BASE, path, { method: "DELETE" });

// Small stale-while-revalidate cache so going back to a screen is instant.
const cache = new Map<string, unknown>();

export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | undefined>(() => (path ? (cache.get(path) as T | undefined) : undefined));
  const [error, setError] = useState<ApiError | Error | undefined>();
  const [loading, setLoading] = useState(!!path && !cache.has(path));

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(!cache.has(path));
    try {
      const d = await get<T>(path);
      cache.set(path, d);
      setData(d);
      setError(undefined);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        // Signed out (or the data was deleted): don't keep showing the previous student's data.
        cache.delete(path);
        setData(undefined);
      }
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, [path]);

  // Refetch whenever the screen comes into focus, showing cached data meanwhile.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return { data, error, loading, reload: load };
}

export function invalidate(prefix = "") {
  for (const k of cache.keys()) if (k.startsWith(prefix)) cache.delete(k);
}
