import {createRoot} from "react-dom/client";

import {BootFailure} from "./BootFailure";

export function renderBootFailure(element: Element, error: unknown): void {
  createRoot(element).render(<BootFailure error={error} />);
}
