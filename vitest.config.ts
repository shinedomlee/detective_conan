import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@dc/core": path.resolve(__dirname, "packages/core/src/index.ts"),
      "@dc/compiler": path.resolve(__dirname, "packages/compiler/src/index.ts"),
      "@dc/engine": path.resolve(__dirname, "packages/engine/src/index.ts"),
      "@dc/adapters": path.resolve(__dirname, "packages/adapters/src/index.ts"),
    },
  },
  test: {
    include: ["packages/*/src/**/*.test.ts"],
    benchmark: {
      include: ["packages/*/src/**/*.bench.ts"],
    },
  },
});
