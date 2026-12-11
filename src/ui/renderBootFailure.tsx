import {createRoot} from "react-dom/client";

import {BootFailure} from "./BootFailure.js";

export type RenderBootFailureOptions = {
  /** Shows the error chain on screen. Meant for development; off by default. */
  readonly showDetails?: boolean;
};

export function renderBootFailure(element: Element, error: unknown, options: RenderBootFailureOptions = {}): void {
  createRoot(element).render(<BootFailure error={error} showDetails={options.showDetails} />);
}
