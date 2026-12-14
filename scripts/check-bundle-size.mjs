import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const MAX_INITIAL_GZIP_BYTES = 300 * 1024; // 300 KB NF-03 cap
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "packages/app/dist");
const indexPath = path.join(distDir, "index.html");

if (!fs.existsSync(indexPath)) {
  console.error(`Missing built index.html at ${indexPath}`);
  process.exit(1);
}

const html = fs.readFileSync(indexPath, "utf8");
const initialRefs = new Set();

for (const match of html.matchAll(/(?:src|href)="(\.?\/assets\/[^"]+\.(?:js|css))"/g)) {
  const ref = match[1]?.replace(/^\.?\/assets\//, "");
  if (ref) initialRefs.add(ref);
}

const assetsDir = path.join(distDir, "assets");
const assetFiles = fs
  .readdirSync(assetsDir)
  .filter((f) => f.endsWith(".js") || f.endsWith(".css"))
  .sort();

let initialGzipTotal = 0;
let lazyGzipTotal = 0;

console.log("Bundle size breakdown (gzipped):");
for (const file of assetFiles) {
  const raw = fs.readFileSync(path.join(assetsDir, file));
  const gz = zlib.gzipSync(raw).length;
  const isInitial = initialRefs.has(file);
  if (isInitial) {
    initialGzipTotal += gz;
  } else {
    lazyGzipTotal += gz;
  }
  const tag = isInitial ? "initial" : "lazy   ";
  console.log(`  [${tag}] ${file}: ${(gz / 1024).toFixed(2)} KB gzip (${(raw.length / 1024).toFixed(2)} KB raw)`);
}

console.log(
  `Initial load total: ${(initialGzipTotal / 1024).toFixed(2)} KB gzip / ${(MAX_INITIAL_GZIP_BYTES / 1024).toFixed(0)} KB budget (lazy chunks: ${(lazyGzipTotal / 1024).toFixed(2)} KB gzip)`
);

if (initialRefs.size === 0 || initialGzipTotal === 0) {
  console.error("Failed to detect initial bundle assets in index.html");
  process.exit(1);
}

if (initialGzipTotal > MAX_INITIAL_GZIP_BYTES) {
  console.error(
    `Initial bundle exceeds 300 KB NF-03 budget: ${initialGzipTotal} > ${MAX_INITIAL_GZIP_BYTES} bytes`
  );
  process.exit(1);
}

