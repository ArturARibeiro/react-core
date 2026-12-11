import {AppConfigToken} from "@zovuh/react-core/config";
import {definePlatform, type PlatformDefinition} from "@zovuh/react-core/module";

/** Browser platform. `news` is the feature gate read by the news module. */
export function createHostPlatform(news: boolean): PlatformDefinition {
  return definePlatform({
    id: "browser",
    services(services) {
      services.value(
        AppConfigToken,
        Object.freeze({
          platform: "browser",
          features: {news},
        }),
      );
    },
  });
}
