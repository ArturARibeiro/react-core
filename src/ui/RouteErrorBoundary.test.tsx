import {act} from "react";
import {createRoot} from "react-dom/client";
import {createInstance} from "i18next";
import {I18nextProvider, initReactI18next} from "react-i18next";
import {createMemoryRouter, data, RouterProvider} from "react-router";
import {afterEach, describe, expect, it, vi} from "vitest";

import {ServiceContainer} from "@zovuh/react-core/di";
import {TelemetryToken, type Telemetry} from "@zovuh/react-core/telemetry";

import en from "./i18n/en.js";
import {createRouteErrorBoundary} from "./RouteErrorBoundary.js";
import {ServiceContext} from "./ServiceContext.js";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;

const Boundary = createRouteErrorBoundary();
const cleanups: (() => void)[] = [];

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
});

async function mount(router: ReturnType<typeof createMemoryRouter>, telemetry: Telemetry) {
  const i18n = createInstance();
  await i18n.use(initReactI18next).init({
    lng: "en",
    resources: {en: {core: en}},
    interpolation: {escapeValue: false},
  });
  const services = new ServiceContainer().value(TelemetryToken, telemetry);
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  await act(async () => {
    root.render(
      <ServiceContext.Provider value={services}>
        <I18nextProvider i18n={i18n}>
          <RouterProvider router={router} />
        </I18nextProvider>
      </ServiceContext.Provider>,
    );
  });
  cleanups.push(() => {
    act(() => root.unmount());
    element.remove();
  });
}

describe("RouteErrorBoundary telemetry", () => {
  it("emits route_error once for an unexpected error", async () => {
    const track = vi.fn();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    function Boom(): never {
      throw new Error("render exploded");
    }
    const router = createMemoryRouter([{path: "/", Component: Boom, ErrorBoundary: Boundary}]);

    await mount(router, {track});

    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith({type: "route_error", message: "render exploded"});
    consoleError.mockRestore();
  });

  it("does not emit route_error for a 404", async () => {
    const track = vi.fn();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const router = createMemoryRouter([
      {
        path: "/",
        loader: () => {
          throw data(null, {status: 404});
        },
        ErrorBoundary: Boundary,
      },
    ]);

    await mount(router, {track});

    expect(track).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
