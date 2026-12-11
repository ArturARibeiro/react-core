/** Principal kinds used by package access tests. */
export {};

declare module "../ports/access/PrincipalKind" {
  interface PrincipalKindCatalog {
    user: true;
    admin: true;
    platform: true;
  }
}
