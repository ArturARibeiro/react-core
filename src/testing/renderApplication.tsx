import {createElement} from "react";

import type {Application} from "@zovuh/react-core/application";
import {AppRoot} from "@zovuh/react-core/ui";

/** Element tree for Testing Library: `<AppRoot app={app} />`. */
export function renderApplication(app: Application) {
  return createElement(AppRoot, {app});
}
