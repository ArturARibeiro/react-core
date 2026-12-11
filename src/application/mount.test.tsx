import {useEffect} from "react";
import {describe, expect, it, vi} from "vitest";

import {defineModule} from "@zovuh/react-core/module";
import {createTestApplication} from "@zovuh/react-core/testing";

async function mountWith(Component: () => unknown, options?: Parameters<Awaited<ReturnType<typeof createTestApplication>>["mount"]>[1]) {
  const home = defineModule({
    id: "home",
    routes: [{path: "/", lazy: async () => ({Component: Component as never})}],
  });
  const app = await createTestApplication({modules: [home]});
  const root = document.createElement("div");
  document.body.append(root);
  const unmount = app.mount(root, options);
  return {
    root,
    async done() {
      await unmount();
      root.remove();
    },
  };
}

describe("Application.mount options", () => {
  it("wraps the tree in StrictMode by default (effects run twice in development)", async () => {
    const effect = vi.fn();
    const Page = () => {
      useEffect(() => effect(), []);
      return <p>page</p>;
    };

    const {root, done} = await mountWith(Page);
    await vi.waitFor(() => expect(root.textContent).toBe("page"));

    expect(effect).toHaveBeenCalledTimes(2);
    await done();
  });

  it("skips StrictMode with strictMode: false", async () => {
    const effect = vi.fn();
    const Page = () => {
      useEffect(() => effect(), []);
      return <p>page</p>;
    };

    const {root, done} = await mountWith(Page, {strictMode: false});
    await vi.waitFor(() => expect(root.textContent).toBe("page"));

    expect(effect).toHaveBeenCalledTimes(1);
    await done();
  });

  it("hands React's error callbacks to createRoot", async () => {
    const onCaughtError = vi.fn();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Broken = () => {
      throw new Error("render exploded");
    };

    const {done} = await mountWith(Broken, {onCaughtError, strictMode: false});
    await vi.waitFor(() => expect(onCaughtError).toHaveBeenCalled());

    expect(onCaughtError.mock.calls[0]?.[0]).toMatchObject({message: "render exploded"});
    consoleError.mockRestore();
    await done();
  });

  it("uses identifierPrefix for useId", async () => {
    const {useId} = await import("react");
    let id = "";
    const Page = () => {
      id = useId();
      return <p>page</p>;
    };

    const {root, done} = await mountWith(Page, {identifierPrefix: "zv-", strictMode: false});
    await vi.waitFor(() => expect(root.textContent).toBe("page"));

    expect(id).toContain("zv-");
    await done();
  });
});
