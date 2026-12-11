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

/**
 * Groups modules (already in dependency order) into levels: a module sits one level
 * after the deepest of its dependencies. Modules in the same level do not depend on
 * each other, so they can boot at the same time. Dependencies that are not in
 * `modules` (for example, disabled ones) are ignored.
 */
export function groupByDependencyLevel(modules: readonly ModuleDefinition[]): readonly (readonly ModuleDefinition[])[] {
  const levelOf = new Map<string, number>();
  const levels: ModuleDefinition[][] = [];

  for (const module of modules) {
    let level = 0;
    for (const dependency of module.dependsOn ?? []) {
      const dependencyLevel = levelOf.get(dependency.id);
      if (dependencyLevel !== undefined) {
        level = Math.max(level, dependencyLevel + 1);
      }
    }
    levelOf.set(module.id, level);
    (levels[level] ??= []).push(module);
  }

  return levels;
}
