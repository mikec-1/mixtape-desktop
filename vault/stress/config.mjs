export default { test: { environment: "jsdom", setupFiles: ["src/test.setup.ts"], include: ["vault/stress/live.spec.mjs"], testTimeout: 3600000 } };
