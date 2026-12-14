import {describe, expect, it} from "vitest";

import type {AnyModuleDefinition} from "./LazyModuleDefinition.js";
import {defineLazyModule} from "./LazyModuleDefinition.js";
import {defineModule, type ModuleDefinition} from "./ModuleDefinition.js";
import {groupByDependencyLevel, resolveModuleGraph} from "./resolveModuleGraph.js";

const ids = (modules: readonly AnyModuleDefinition[]) => modules.map((module) => module.id);

describe("resolveModuleGraph", () => {
  it("places dependencies first and otherwise keeps the registration order", () => {
    const shell = defineModule({id: "shell"});
    const auth = defineModule({id: "auth"});
    const feed = defineModule({id: "feed", dependsOn: [shell, auth]});

    expect(ids(resolveModuleGraph([feed, auth, shell]))).toEqual(["shell", "auth", "feed"]);
  });

  it("rejects duplicated ids", () => {
    const a = defineModule({id: "a"});
    expect(() => resolveModuleGraph([a, defineModule({id: "a"})])).toThrow(
      expect.objectContaining({code: "module_duplicated"}),
    );
  });

  it("rejects dependencies that are not registered", () => {
    const shell = defineModule({id: "shell"});
    const feed = defineModule({id: "feed", dependsOn: [shell]});

    expect(() => resolveModuleGraph([feed])).toThrow(
      expect.objectContaining({code: "module_dependency_missing", message: expect.stringContaining('"shell"')}),
    );
  });

  it("reports cycles with the full path", () => {
    const deps: ModuleDefinition[] = [];
    const a = defineModule({id: "a", dependsOn: deps});
    const b = defineModule({id: "b", dependsOn: [a]});
    deps.push(b);

    expect(() => resolveModuleGraph([a, b])).toThrow(
      expect.objectContaining({code: "module_cycle", message: expect.stringContaining("a → b → a")}),
    );
  });
});

describe("groupByDependencyLevel", () => {
  it("puts a module one level after its deepest dependency", () => {
    const base = defineModule({id: "base"});
    const side = defineModule({id: "side"});
    const mid = defineModule({id: "mid", dependsOn: [base]});
    const top = defineModule({id: "top", dependsOn: [mid, side]});

    const levels = groupByDependencyLevel(resolveModuleGraph([top, mid, side, base]) as ModuleDefinition[]);

    expect(levels.map((level) => level.map((module) => module.id).sort())).toEqual([["base", "side"], ["mid"], ["top"]]);
  });

  it("rejects an eager module that depends on a lazy one", () => {
    const lazy = defineLazyModule({
      id: "lazy",
      routePrefixes: ["/lazy"],
      load: async () => defineModule({id: "lazy"}),
    });
    const eager = defineModule({id: "eager", dependsOn: [lazy]});

    expect(() => resolveModuleGraph([eager, lazy])).toThrow(
      expect.objectContaining({code: "module_lazy_dependency"}),
    );
  });

  it("ignores dependencies that are not in the list (disabled modules)", () => {
    const off = defineModule({id: "off"});
    const on = defineModule({id: "on", dependsOn: [off]});

    expect(groupByDependencyLevel([on]).map((level) => level.map((module) => module.id))).toEqual([["on"]]);
  });
});
