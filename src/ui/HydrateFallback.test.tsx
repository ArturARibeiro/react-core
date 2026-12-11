import {renderToString} from "react-dom/server";
import {describe, expect, it} from "vitest";

import {HydrateFallback} from "./HydrateFallback.js";

describe("HydrateFallback", () => {
  const html = renderToString(<HydrateFallback />);

  it("keeps the class names hosts already style, and is announced as a status", () => {
    expect(html).toContain('class="zovuh-splash"');
    expect(html).toContain("zovuh-splash__spinner");
    expect(html).toContain('role="status"');
  });

  it("ships default styles that do not outrank host CSS", () => {
    expect(html).toContain("<style>");
    expect(html).toContain("@keyframes zovuh-spin");
    // Every selector of the default sheet sits inside :where(), i.e. zero specificity.
    const sheet = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? "";
    const selectors = sheet.match(/^[^@\n{][^{]*(?=\{)/gm) ?? [];
    expect(selectors.length).toBeGreaterThan(0);
    expect(selectors.every((selector) => selector.startsWith(":where("))).toBe(true);
  });
});
