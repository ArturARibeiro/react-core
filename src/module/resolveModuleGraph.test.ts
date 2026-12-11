import {describe, expect, it} from "vitest";

import {defineModule, type ModuleDefinition} from "./ModuleDefinition.js";
import {resolveModuleGraph} from "./resolveModuleGraph.js";

const ids = (modules: readonly ModuleDefinition[]) => modules.map((module) => module.id);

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
