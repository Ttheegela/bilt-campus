// API client. Web uses the same origin as the page; the phone (Expo Go) uses EXPO_PUBLIC_API_URL, the laptop's
// server over Tailscale HTTPS. Bilt member reads can go to the laptop's live server when the Live toggle is on,
// and fall back to this server's recorded data if the laptop can't be reached.
import { Platform } from "react-native";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

const BASE = Platform.OS === "web" ? "" : (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8888");
const LIVE_BASE = process.env.EXPO_PUBLIC_LIVE_API_URL ?? "";
// Only in the laptop's phone build (never set on Netlify): lets the laptop server return live Bilt data.
const LIVE_TOKEN = process.env.EXPO_PUBLIC_LIVE_TOKEN;

/** Public files (partner images) live next to the web app; the phone loads them from the API host. */
export const imageUrl = (path: string) => (path.startsWith("http") ? path : BASE + path);

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let live = false;
const liveListeners = new Set<(v: boolean) => void>();
export const liveAvailable = () => !!LIVE_BASE;
export function setLive(v: boolean) {
  live = v;
  cache.clear();
  liveListeners.forEach((l) => l(v));
}
export function useLive(): [boolean, (v: boolean) => void] {
  const [v, set] = useState(live);
  useEffect(() => {
    liveListeners.add(set);
    return () => void liveListeners.delete(set);
  }, []);
  return [v, setLive];
}

async function request<T>(base: string, path: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(base + path, {
      ...init,
      signal: ctrl.signal,
      credentials: base === LIVE_BASE && base ? "omit" : "include",
      headers: { "content-type": "application/json", ...(LIVE_TOKEN ? { "x-live-token": LIVE_TOKEN } : {}), ...(init.headers ?? {}) },
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`);
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

const isBiltRead = (path: string) => path.startsWith("/api/bilt/") || path.startsWith("/api/restaurants");

export async function get<T>(path: string): Promise<T> {
  if (live && LIVE_BASE && isBiltRead(path)) {
    try {
      return await request<T>(LIVE_BASE, path, {}, 5000);
    } catch {
      // Laptop unreachable: fall through to recorded data.
    }
  }
  return request<T>(BASE, path);
}

export const post = <T>(path: string, body: unknown) => request<T>(BASE, path, { method: "POST", body: JSON.stringify(body) });
export const del = <T>(path: string) => request<T>(BASE, path, { method: "DELETE" });

// Small stale-while-revalidate cache so going back to a screen is instant.
const cache = new Map<string, unknown>();

export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | undefined>(() => (path ? (cache.get(path) as T | undefined) : undefined));
  const [error, setError] = useState<ApiError | Error | undefined>();
  const [loading, setLoading] = useState(!!path && !cache.has(path));
  const [liveOn] = useLive();

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(!cache.has(path));
    try {
      const d = await get<T>(path);
      cache.set(path, d);
      setData(d);
      setError(undefined);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, [path]);

  // Refetch whenever the screen comes into focus (and when Live is toggled), showing cached data meanwhile.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load, liveOn]),
  );

  return { data, error, loading, reload: load };
}

export function invalidate(prefix = "") {
  for (const k of cache.keys()) if (k.startsWith(prefix)) cache.delete(k);
}
