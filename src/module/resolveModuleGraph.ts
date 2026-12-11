import {AppError} from "@zovuh/react-core/error";

import type {ModuleDefinition} from "./ModuleDefinition.js";

/**
 * Validates the module list and orders it so each module comes after its
 * dependencies. The registered list is the single source of truth: a dependency
 * that is not in it is an error, not an implicit registration.
 */
export function resolveModuleGraph(modules: readonly ModuleDefinition[]): readonly ModuleDefinition[] {
  const byId = new Map<string, ModuleDefinition>();

  for (const module of modules) {
    if (byId.has(module.id)) {
      throw new AppError("module_duplicated", `Module "${module.id}" is registered more than once.`);
    }
    byId.set(module.id, module);
  }

  const ordered: ModuleDefinition[] = [];
  const done = new Set<string>();
  const path: string[] = [];

  const visit = (module: ModuleDefinition): void => {
    if (done.has(module.id)) {
      return;
    }

    if (path.includes(module.id)) {
      const cycle = [...path.slice(path.indexOf(module.id)), module.id].join(" → ");
      throw new AppError("module_cycle", `Circular module dependency: ${cycle}.`);
    }

    path.push(module.id);
    for (const dependency of module.dependsOn ?? []) {
      if (byId.get(dependency.id) !== dependency) {
        throw new AppError(
          "module_dependency_missing",
          `Module "${module.id}" depends on "${dependency.id}", which is not registered.`,
        );
      }
      visit(dependency);
    }
    path.pop();

    done.add(module.id);
    ordered.push(module);
  };

  modules.forEach(visit);
  return ordered;
}
