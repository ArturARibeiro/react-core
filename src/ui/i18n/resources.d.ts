import type en from "./en";

declare module "i18next" {
  interface ResourceNamespaceMap {
    core: typeof en;
  }
}
