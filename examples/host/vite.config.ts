import {fileURLToPath} from "node:url";
import {defineConfig} from "vite";

import {reactCoreExports} from "../../resolveCore.ts";

const packageRoot = fileURLToPath(new URL("../..", import.meta.url));
const hostRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: hostRoot,
  plugins: [reactCoreExports()],
  server: {
    port: 5173,
    fs: {allow: [packageRoot]},
  },
});
