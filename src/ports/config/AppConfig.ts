import {createToken} from "@zovuh/react-core/di";
import type {Platform} from "@zovuh/react-core/platform";

/**
 * Runtime facts every platform provides. Hosts add fields by augmenting this
 * interface:
 *
 * ```ts
 * declare module "@zovuh/react-core/config/AppConfig" {
 *   interface AppConfig {
 *     readonly apiUrl: string;
 *   }
 * }
 * ```
 */
export interface AppConfig {
  readonly platform: Platform;
}

export const AppConfigToken = createToken<AppConfig>("AppConfig");
