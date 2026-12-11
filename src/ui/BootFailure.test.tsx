import {renderToString} from "react-dom/server";
import {describe, expect, it} from "vitest";

import {AppError} from "@zovuh/react-core/error";

import {BootFailure} from "./BootFailure.js";

describe("BootFailure", () => {
  const error = new AppError("module_boot_failed", "news failed to boot", {cause: new Error("disk on fire")});

  it("shows the error code but not the error chain by default", () => {
    const html = renderToString(<BootFailure error={error} />);

    expect(html).toContain("module_boot_failed");
    expect(html).not.toContain("disk on fire");
  });

  it("shows the error chain when showDetails is on", () => {
    const html = renderToString(<BootFailure error={error} showDetails />);

    expect(html).toContain("news failed to boot");
    expect(html).toContain("disk on fire");
  });
});
