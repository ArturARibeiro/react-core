/// <reference path="../../src/ui/i18n/resources.d.ts" />

export {};

declare module "@zovuh/react-core/navigation/NavigationSlot" {
  interface NavigationSlotCatalog {
    sidebar: true;
  }
}

declare module "@zovuh/react-core/access/PrincipalKind" {
  interface PrincipalKindCatalog {
    user: true;
    admin: true;
  }
}

declare module "@zovuh/react-core/config/AppConfig" {
  interface AppConfig {
    readonly features: {
      readonly news: boolean;
    };
  }
}

declare module "i18next" {
  interface ResourceNamespaceMap {
    shell: {
      readonly home: string;
      readonly login: string;
      readonly "nav.news": string;
      readonly "nav.audit": string;
    };
    news: {
      readonly title: string;
      readonly audit: string;
    };
  }
}
