import {createApplication} from "@zovuh/react-core/application";

import {news} from "./news";
import {createHostPlatform} from "./platform";
import {shell} from "./shell";

const root = document.getElementById("root");
if (!root) {
  throw new Error("#root missing");
}

const newsOn = new URLSearchParams(window.location.search).get("news") !== "0";

const app = await createApplication({
  i18n: {defaultLocale: "en", supportedLocales: ["en", "pt-BR"]},
  debug: true,
  resolveHome: () => "/",
})
  .usePlatform(createHostPlatform(newsOn))
  .useModules([news, shell])
  .build();

app.mount(root);
