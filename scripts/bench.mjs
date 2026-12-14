// Measures what the library itself costs at startup and on the hot paths, against the
// built package (run `npm run build` first). Numbers vary by machine; compare runs of the
// same machine before and after a change, never absolute values across machines.
//
//   npm run bench
import {performance} from "node:perf_hooks";

import {createToken, ServiceContainer} from "@zovuh/react-core/di";
import {defineLazyModule, defineModule} from "@zovuh/react-core/module";
import {createTestApplication} from "@zovuh/react-core/testing";

const noop = () => null;

function moduleSet(count, routesPerModule, bootDelayMs = 0) {
  return Array.from({length: count}, (_, i) =>
    defineModule({
      id: `m${i}`,
      routes: Array.from({length: routesPerModule}, (_, r) => ({
        path: `/m${i}/r${r}/:id`,
        lazy: async () => ({Component: noop}),
      })),
      navigation: [{id: `nav${i}`, label: `m${i}`, to: `/m${i}/r0/1`, slots: ["sidebar"]}],
      boot: bootDelayMs > 0 ? () => new Promise((resolve) => setTimeout(resolve, bootDelayMs)) : undefined,
    }),
  );
}

function lazySet(count, bootDelayMs = 0) {
  return Array.from({length: count}, (_, i) =>
    defineLazyModule({
      id: `l${i}`,
      routePrefixes: [`/l${i}`],
      load: async () =>
        defineModule({
          id: `l${i}`,
          routes: [{path: `/l${i}`, lazy: async () => ({Component: noop})}],
          boot: bootDelayMs > 0 ? () => new Promise((resolve) => setTimeout(resolve, bootDelayMs)) : undefined,
        }),
    }),
  );
}

async function median(label, runs, task) {
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const started = performance.now();
    await task();
    samples.push(performance.now() - started);
  }
  samples.sort((a, b) => a - b);
  const mid = samples[Math.floor(samples.length / 2)];
  console.log(`${label.padEnd(58)} ${mid.toFixed(2).padStart(9)} ms  (median of ${runs})`);
}

// Warm-up: first build pays for module loading and JIT.
await createTestApplication({modules: moduleSet(5, 2)}).then((app) => app.dispose());

await median("build: 500 modules x 10 routes", 5, async () => {
  const app = await createTestApplication({modules: moduleSet(500, 10)});
  await app.dispose();
});

for (const mode of ["parallel", "sequential"]) {
  await median(`boot: 20 independent modules, 10 ms hook each (${mode})`, 5, async () => {
    const {createApplication} = await import("@zovuh/react-core/application");
    const {createMemoryRouter} = await import("react-router");
    const {createFakePlatform} = await import("@zovuh/react-core/testing");
    const app = await createApplication({
      i18n: {defaultLocale: "en", supportedLocales: ["en"]},
      bootMode: mode,
      createRouter: (routes, options) => createMemoryRouter(routes, options),
    })
      .usePlatform(createFakePlatform())
      .useModules(moduleSet(20, 1, 10))
      .build();
    await app.dispose();
  });
}

await median("build: 100 eager modules (with 10ms boot)", 5, async () => {
  const app = await createTestApplication({modules: moduleSet(100, 1, 10)});
  await app.dispose();
});

await median("build: 100 lazy descriptors (body not loaded)", 5, async () => {
  const app = await createTestApplication({modules: lazySet(100, 10)});
  await app.dispose();
});

await median("loadModule: one of 100 lazy (10ms boot)", 5, async () => {
  const app = await createTestApplication({modules: lazySet(100, 10)});
  await app.loadModule("l50");
  await app.dispose();
});

const Token = createToken("Bench");
const services = new ServiceContainer().singleton(Token, () => ({}));
services.resolve(Token);
const iterations = 2_000_000;
const started = performance.now();
for (let i = 0; i < iterations; i++) {
  services.resolve(Token);
}
const perCall = ((performance.now() - started) * 1e6) / iterations;
console.log(`${"resolve: cached singleton".padEnd(58)} ${perCall.toFixed(1).padStart(9)} ns/call`);
