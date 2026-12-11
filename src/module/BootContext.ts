import type {ServiceResolver} from "@zovuh/react-core/di";

/** What a module's `boot` hook receives, once every service is registered. */
export type BootContext = {
  readonly services: ServiceResolver;
};
