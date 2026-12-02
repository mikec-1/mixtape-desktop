export const safeJson = <T>(raw: string | null | undefined, fallback: T): T => { try { return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; } };
export const safeLsGet = (k: string): string | null => { try { return typeof localStorage !== "undefined" ? localStorage.getItem(k) : null; } catch { return null; } };
export const safeLsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };
export const safeLsDel = (k: string) => { try { localStorage.removeItem(k); } catch {} };
