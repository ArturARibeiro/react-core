import {AppConfigToken} from "@zovuh/react-core/config";
import {defineModule} from "@zovuh/react-core/module";

import {NewsPermission} from "./permissions";
import {shell, shellLayout} from "./shell";

function NewsPage() {
  return <h1>Newsroom</h1>;
}

function AuditPage() {
  return <h1>Audit log</h1>;
}

/** Feature module. Stays out of the app when `AppConfig.features.news` is false (`?news=0`). */
export const news = defineModule({
  id: "news",
  dependsOn: [shell],
  enabled: (services) => services.resolve(AppConfigToken).features.news,
  routes: [
    {
      path: "/news",
      layout: shellLayout,
      access: {anyPermission: [NewsPermission.View, NewsPermission.Publish]},
      lazy: async () => ({Component: NewsPage}),
    },
    {
      path: "/audit",
      layout: shellLayout,
      access: {kind: "admin", permission: NewsPermission.View},
      lazy: async () => ({Component: AuditPage}),
    },
  ],
  navigation: [
    {
      id: "news",
      label: "news:title",
      to: "/news",
      slots: ["sidebar"],
      order: 1,
      access: {anyPermission: [NewsPermission.View, NewsPermission.Publish]},
    },
    {
      id: "audit",
      label: "news:audit",
      to: "/audit",
      slots: ["sidebar"],
      order: 2,
      access: {kind: "admin", permission: NewsPermission.View},
    },
  ],
  translations: {
    en: async () => ({default: {title: "News", audit: "Audit"}}),
    "pt-BR": async () => ({default: {title: "Notícias", audit: "Auditoria"}}),
  },
});
