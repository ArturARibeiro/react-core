import type {PrincipalKind} from "@zovuh/react-core/access";

const ORDER = ["user", "admin", "platform"] as const;

/** Test helper: cumulative kind check for the package's test principal catalog. */
export function isKindAtLeast(kind: PrincipalKind, minimum: PrincipalKind): boolean {
  const actual = ORDER.indexOf(kind as (typeof ORDER)[number]);
  const required = ORDER.indexOf(minimum as (typeof ORDER)[number]);
  return actual >= required;
}
