// Imports every public entry point of the built package using plain Node ESM
// (no bundler), the way a consumer's runtime would. Fails on missing extensions,
// broken `exports` targets or unresolved self-references.
import {readFileSync} from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const failures = [];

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
