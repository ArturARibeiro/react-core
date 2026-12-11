import type {PermissionCodesOf} from "@zovuh/react-core/access";

export const NewsPermission = {
  View: "news.view",
  Publish: "news.publish",
} as const;

declare module "@zovuh/react-core/access/PermissionCatalog" {
  interface PermissionCatalog extends Record<PermissionCodesOf<typeof NewsPermission>, true> {}
}
