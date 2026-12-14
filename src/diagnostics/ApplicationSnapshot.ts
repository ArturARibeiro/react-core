export type BootTiming = {
  readonly phase: string;
  readonly owner: string;
  readonly ms: number;
};

export type ApplicationSnapshot = {
  readonly platformId: string;
  readonly modules: readonly {
    readonly id: string;
    readonly dependsOn: readonly string[];
    /** False when a gate kept the module out of registration and boot. */
    readonly enabled: boolean;
    /** True when the entry only holds a lazy descriptor. */
    readonly lazy?: boolean;
    /** False for an enabled lazy module that has not been loaded yet. */
    readonly loaded?: boolean;
  }[];
  readonly routes: readonly {readonly path: string; readonly owner: string}[];
  readonly navigation: readonly {
    readonly id: string;
    readonly to: string;
    readonly slots: readonly string[];
    readonly owner: string;
  }[];
  readonly services: readonly string[];
  readonly i18n: {
    readonly defaultLocale: string;
    readonly supportedLocales: readonly string[];
    readonly namespaces: readonly string[];
  };
  readonly boot: readonly BootTiming[];
};
