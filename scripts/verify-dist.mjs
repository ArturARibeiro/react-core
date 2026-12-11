// Imports every public entry point of the built package using plain Node ESM
// (no bundler), the way a consumer's runtime would. Fails on missing extensions,
// broken `exports` targets or unresolved self-references.
import {readdirSync, readFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const failures = [];

// `import.meta.env` only exists in Vite: shipping it crashes in Node, webpack, Next, esbuild...
const distDir = fileURLToPath(new URL("../dist", import.meta.url));
const bundlerOnly = [];
(function scan(dir) {
  for (const entry of readdirSync(dir, {withFileTypes: true})) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      scan(full);
    } else if (entry.name.endsWith(".js") && /\bimport\.meta\b/.test(readFileSync(full, "utf8"))) {
      bundlerOnly.push(full.slice(distDir.length + 1));
    }
  }
})(distDir);

if (bundlerOnly.length > 0) {
  failures.push(...bundlerOnly);
  console.error(`FAIL import.meta used in dist (bundler-specific):\n     ${bundlerOnly.join("\n     ")}`);
}

for (const subpath of Object.keys(pkg.exports)) {
  const specifier = `${pkg.name}${subpath.slice(1)}`;
  try {
    await import(specifier);
    console.log(`ok   ${specifier}`);
  } catch (error) {
    failures.push(specifier);
    console.error(`FAIL ${specifier}\n     ${error instanceof Error ? error.message : error}`);
  }
}

if (failures.length > 0) {
  console.error(`\n${failures.length} entry point(s) cannot be imported from dist/.`);
  process.exit(1);
}
console.log(`\nAll ${Object.keys(pkg.exports).length} entry points load in Node.`);
