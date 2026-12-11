import {useCallback} from "react";

import {RoutePrefetcherToken} from "@zovuh/react-core/routing";

import {useService} from "./useService.js";

/** Returns a stable callback that warms the chunk of a route (e.g. on hover/focus). */
export function usePrefetchRoute(): (path: string) => void {
  const prefetcher = useService(RoutePrefetcherToken);
  return useCallback((path: string) => prefetcher.prefetch(path), [prefetcher]);
}
