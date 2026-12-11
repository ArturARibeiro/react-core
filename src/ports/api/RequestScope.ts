import {createToken} from "@zovuh/react-core/di";

/**
 * Optional port: extra headers merged into every API call (tenant scope,
 * workspace id, …). Implemented by the host when needed.
 */
export interface RequestScope {
  headers(): Readonly<Record<string, string>>;
}

export const RequestScopeToken = createToken<RequestScope>("RequestScope");
