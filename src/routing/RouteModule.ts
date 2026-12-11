import type {ComponentType} from "react";
import type {LoaderFunction} from "react-router";

/** What a lazily imported route or layout chunk provides to the router. */
export type RouteModule = {
  readonly Component: ComponentType;
  readonly ErrorBoundary?: ComponentType;
  readonly loader?: LoaderFunction;
  readonly handle?: unknown;
};

export type RouteModuleLoader = () => Promise<RouteModule>;
