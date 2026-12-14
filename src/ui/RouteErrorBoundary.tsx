import {type ComponentType, useEffect} from "react";
import {useTranslation} from "react-i18next";
import {isRouteErrorResponse, Link, useLocation, useRouteError} from "react-router";

import {TelemetryToken} from "@zovuh/react-core/telemetry";

import {isChunkLoadError} from "./isChunkLoadError.js";
import {useServices} from "./useService.js";

/** Same error object rendered twice (StrictMode) is reported once. */
const reported = new WeakSet<object>();

export type ResolveHome = (pathname: string) => string;

export type RouteErrorBoundaryOptions = {
  /** Logs unexpected errors (anything but 404/403) to the console. Off by default. */
  readonly debug?: boolean;
};

/** Router-level error screen: unknown routes, thrown errors and stale chunks after a deploy. */
export function createRouteErrorBoundary(
  resolveHome: ResolveHome = () => "/",
  options: RouteErrorBoundaryOptions = {},
): ComponentType {
  return function RouteErrorBoundary() {
    const error = useRouteError();
    const {t} = useTranslation("core");
    const {pathname} = useLocation();
    const home = resolveHome(pathname);

    const notFound = isRouteErrorResponse(error) && error.status === 404;
    const forbidden = isRouteErrorResponse(error) && error.status === 403;
    const outdated = isChunkLoadError(error);
    const services = useServices();

    useEffect(() => {
      if (notFound || forbidden || !services.has(TelemetryToken)) {
        return;
      }
      if (typeof error === "object" && error !== null) {
        if (reported.has(error)) {
          return;
        }
        reported.add(error);
      }
      services.resolve(TelemetryToken).track({type: "route_error", message: messageOf(error)});
    }, [error, forbidden, notFound, services]);

    if (options.debug && !notFound && !forbidden) {
      console.error(error);
    }

    return (
      <div
        role="alert"
        style={{
          display: "flex",
          minHeight: "100%",
          flex: 1,
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
          textAlign: "center",
        }}
      >
        <h1 style={{fontSize: "1.25rem", fontWeight: 600}}>{t(titleKey(notFound, forbidden, outdated))}</h1>
        <div style={{display: "flex", gap: "0.75rem"}}>
          {notFound || forbidden ? (
            <Link to={home} style={{textDecoration: "underline"}}>
              {t("error.home")}
            </Link>
          ) : (
            <button type="button" style={{textDecoration: "underline"}} onClick={() => window.location.reload()}>
              {t("error.reload")}
            </button>
          )}
        </div>
      </div>
    );
  };
}

/** Default boundary: home is always `/`. */
export const RouteErrorBoundary = createRouteErrorBoundary();

function messageOf(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (isRouteErrorResponse(error)) {
    return String(error.status);
  }
  return String(error);
}

function titleKey(notFound: boolean, forbidden: boolean, outdated: boolean) {
  if (notFound) {
    return "error.notFound" as const;
  }
  if (forbidden) {
    return "error.forbidden" as const;
  }
  if (outdated) {
    return "error.outdated" as const;
  }
  return "error.title" as const;
}
