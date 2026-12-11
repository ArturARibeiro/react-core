import {createToken} from "@zovuh/react-core/di";

export type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type ApiRequest = {
  readonly method: ApiMethod;
  /** Logical path as understood by the host's transport (`"admin/news"`, `"v1/users"`, …). */
  readonly path: string;
  /** Already serialized query string parameters. */
  readonly query: URLSearchParams;
  /** JSON-serializable value or `FormData` (uploads). */
  readonly body?: unknown;
  readonly headers: Readonly<Record<string, string>>;
  readonly signal?: AbortSignal;
};

export type ApiResponse = {
  readonly status: number;
  readonly headers: Headers;
  /** Parsed JSON, or `undefined` when the response has no body. */
  readonly body: unknown;
};

/**
 * Platform port: sends a request to the backend, authenticated. Network
 * failures reject; HTTP errors resolve with their status (the host's API client
 * turns them into domain errors).
 */
export interface ApiTransport {
  send(request: ApiRequest): Promise<ApiResponse>;
  /**
   * Absolute or same-origin URL of a binary resource (an image's `src`, a download
   * link). How credentials are attached is the platform's business.
   */
  resourceUrl(path: string): string;
}

export const ApiTransportToken = createToken<ApiTransport>("ApiTransport");
