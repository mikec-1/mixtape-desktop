import { resolve } from "node:path";
import { existsSync, statSync } from "node:fs";
import { albumQueries, albumItems, discoverFma } from "./fma.mjs";
import { acquire, cachedSearch, inspectSelected } from "./archive.mjs";
import { runBulk } from "./bulk.mjs";

const root = resolve(process.argv[2] ?? "../vault-review");
runBulk(root);
try {
  const zip = resolve(root, "research/fma_metadata.zip");
  const data = resolve(root, "research/fma.json");
  if (existsSync(zip) && (!existsSync(data) || statSync(zip).mtimeMs > statSync(data).mtimeMs)) {
    await discoverFma(root);
    runBulk(root);
  }
  const stats = await acquire(root);
  console.log(stats);
  if (stats.failed) process.exitCode = 1;
  const hasFma = existsSync(resolve(root, "research/fma.json"));
  if (hasFma) {
    const albums = await acquire(root, { rows: albumQueries(root) });
    if (albums.failed) process.exitCode = 1;
  }
  const items = hasFma ? albumItems(root, cachedSearch) : [];
  runBulk(root);
  while (await inspectSelected(root, fetch, undefined, items)) runBulk(root);
} finally {
  const final = runBulk(root);
  if (final.errors.length) process.exitCode = 1;
}
