import {AppConfigToken} from "@zovuh/react-core/config";
import {defineLazyModule} from "@zovuh/react-core/module";

import {NewsPermission} from "./permissions";
import {shell} from "./shell";

/**
 * Lazy descriptor in the entry bundle. The real module lives in `news.module.tsx` and
 * loads the first time `/news` or `/audit` is opened (`?news=0` keeps the chunk out).
 */
export const news = defineLazyModule({
  id: "news",
  dependsOn: [shell],
  enabled: (services) => services.resolve(AppConfigToken).features.news,
  routePrefixes: ["/news", "/audit"],
  navigation: [
    {
      id: "news",
      label: "shell:nav.news",
      to: "/news",
      slots: ["sidebar"],
      order: 1,
      access: {anyPermission: [NewsPermission.View, NewsPermission.Publish]},
    },
    {
      id: "audit",
      label: "shell:nav.audit",
      to: "/audit",
      slots: ["sidebar"],
      order: 2,
      access: {kind: "admin", permission: NewsPermission.View},
    },
  ],
  load: () => import("./news.module").then((module) => module.news),
});
