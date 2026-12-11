import {AppConfigToken} from "@zovuh/react-core/config";
import {definePlatform, type PlatformDefinition, type ServicesHook} from "@zovuh/react-core/module";

export type FakePlatformOptions = {
  readonly id?: string;
  readonly services?: ServicesHook;
};

/** Minimal platform for unit/integration tests of the orchestrator. */
export function createFakePlatform(options: FakePlatformOptions = {}): PlatformDefinition {
  const id = options.id ?? "test";
  return definePlatform({
    id,
    services(services) {
      services.value(AppConfigToken, Object.freeze({platform: id}));
      options.services?.(services);
    },
  });
}
