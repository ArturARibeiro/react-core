import {createToken} from "@zovuh/react-core/di";

/**
 * Stable product events the orchestrator emits. The host registers an adapter
 * (Segment, console, no-op); the core never talks to a vendor SDK.
 */
export type TelemetryEvent =
  | {readonly type: "boot"; readonly owner: string; readonly ms: number}
  | {readonly type: "module_load"; readonly id: string; readonly ms: number}
  | {readonly type: "access_denied"; readonly requirement: unknown; readonly url: string}
  | {readonly type: "route_error"; readonly message: string};

export interface Telemetry {
  track(event: TelemetryEvent): void;
}

export const TelemetryToken = createToken<Telemetry>("Telemetry");

/** No-op used when no module registers a Telemetry. */
export const silentTelemetry: Telemetry = {track: () => undefined};
