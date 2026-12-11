import {createContext} from "react";

import type {ServiceResolver} from "@zovuh/react-core/di";

export const ServiceContext = createContext<ServiceResolver | null>(null);
