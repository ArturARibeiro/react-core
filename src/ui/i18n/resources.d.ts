import type en from "./en.js";

declare module "i18next" {
  interface ResourceNamespaceMap {
    core: typeof en;
  }
}
