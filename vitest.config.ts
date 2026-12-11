import {defineConfig} from "vitest/config";

import {reactCoreExports} from "./resolveCore.ts";

export default defineConfig({
  plugins: [reactCoreExports()],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
