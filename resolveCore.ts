import {existsSync, readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import type {Plugin} from "vite";

const packageRoot = fileURLToPath(new URL(".", import.meta.url));

type ExportTarget = string | {readonly import: string};

/** Resolves `@zovuh/react-core/*` to the TypeScript source, for Vite and Vitest. */
export function reactCoreExports(): Plugin {
  const exportsMap = JSON.parse(readFileSync(resolve(packageRoot, "package.json"), "utf8")).exports as Record<
    string,
    ExportTarget
  >;

  return {
    name: "zovuh-react-core-exports",
    enforce: "pre",
    resolveId(source) {
      const id = source.split("?")[0] ?? source;
      if (!id.startsWith("@zovuh/react-core/")) {
        return null;
      }
      const target = exportsMap[`.${id.slice("@zovuh/react-core".length)}`];
      return target ? sourceFile(target) : null;
    },
  };
}

/** Published exports point at `dist`; local tooling keeps compiling the source. */
function sourceFile(target: ExportTarget): string {
  const file = typeof target === "string" ? target : target.import;
  if (file.startsWith("./dist/") && file.endsWith(".js")) {
    const stem = file.slice("./dist/".length, -".js".length);
    const tsx = resolve(packageRoot, "src", `${stem}.tsx`);
    if (existsSync(tsx)) {
      return tsx;
    }
    return resolve(packageRoot, "src", `${stem}.ts`);
  }
  return resolve(packageRoot, file);
}
