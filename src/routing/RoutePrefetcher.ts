import {createToken} from "@zovuh/react-core/di";

/** Warms the chunk of a registered route so the first navigation does not wait on `import()`. */
export interface RoutePrefetcher {
  prefetch(path: string): void;
}

export const RoutePrefetcherToken = createToken<RoutePrefetcher>("RoutePrefetcher");
