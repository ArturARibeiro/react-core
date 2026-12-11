import {useContext} from "react";

import type {ServiceResolver, Token} from "@zovuh/react-core/di";
import {AppError} from "@zovuh/react-core/error";

import {ServiceContext} from "./ServiceContext.js";

/** The application container. Prefer `useService(token)`. */
export function useServices(): ServiceResolver {
  const services = useContext(ServiceContext);

  if (!services) {
    throw new AppError("service_context_missing", "useService() must be used inside <AppRoot>.");
  }

  return services;
}

/** Resolves a service from the application container; the type comes from the token. */
export function useService<T>(token: Token<T>): T {
  return useServices().resolve(token);
}
