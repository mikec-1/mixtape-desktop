// Minimal browser API stubs jsdom lacks so pure modules that import store.ts load cleanly in tests.
const stores = new Map<string, Map<unknown, unknown>>([["kv", new Map()], ["plays", new Map()]]);
const req = <T,>(result: T) => {
  const r = { result, error: null, onsuccess: null as (() => void) | null, onerror: null as (() => void) | null };
  queueMicrotask(() => r.onsuccess?.());
  return r;
};

if (!("indexedDB" in globalThis)) {
  const db = {
    objectStoreNames: { contains: (name: string) => stores.has(name) },
    createObjectStore: (name: string) => (stores.has(name) || stores.set(name, new Map()), {}),
    transaction: (name: string) => ({
      objectStore: () => {
        const m = stores.get(name) ?? new Map();
        return {
          get: (k: unknown) => req(m.get(k)),
          put: (v: unknown, k: unknown) => req((m.set(k, v), k)),
          delete: (k: unknown) => req((m.delete(k), undefined)),
          getAll: () => req([...m.values()]),
          getAllKeys: () => req([...m.keys()]),
          openCursor: () => req(null),
        };
      },
    }),
  };
  Object.defineProperty(globalThis, "indexedDB", {
    value: {
      open: () => {
        const r = { result: db, error: null, onupgradeneeded: null as (() => void) | null, onsuccess: null as (() => void) | null, onerror: null as (() => void) | null };
        queueMicrotask(() => (r.onupgradeneeded?.(), r.onsuccess?.()));
        return r;
      },
    },
  });
}

if (!("IDBKeyRange" in globalThis)) {
  Object.defineProperty(globalThis, "IDBKeyRange", { value: { bound: (lower: unknown, upper: unknown) => ({ lower, upper }) } });
}

if (typeof window !== "undefined" && !window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (media: string) => ({ matches: false, media, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }),
  });
}

if (typeof HTMLMediaElement !== "undefined") {
  HTMLMediaElement.prototype.load = () => {};
}
