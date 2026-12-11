import type {PermissionCode} from "./PermissionCatalog.js";
import type {PrincipalKind} from "./PrincipalKind.js";

/**
 * What a route or navigation item demands. Every listed condition must hold:
 * - `kind`: minimum principal kind (semantics defined by the host);
 * - `permission`: permission code(s), all required;
 * - `anyPermission`: at least one of these codes.
 */
export type AccessRequirement = {
  readonly kind?: PrincipalKind;
  readonly permission?: PermissionCode | readonly PermissionCode[];
  readonly anyPermission?: readonly PermissionCode[];
};

/** Normalizes `permission` to a list. */
export function requiredPermissions(requirement: AccessRequirement): readonly string[] {
  const {permission} = requirement;
  if (permission === undefined) {
    return [];
  }
  return typeof permission === "string" ? [permission] : permission;
}

/** True when the requirement depends on permissions (and not only on the kind). */
export function needsPermissions(requirement: AccessRequirement): boolean {
  return requiredPermissions(requirement).length > 0 || (requirement.anyPermission?.length ?? 0) > 0;
}

/** Facts a policy already has in memory. Kind order is not stored here. */
export type AccessSubject = {
  readonly kind?: PrincipalKind;
  readonly permissions?: readonly string[];
};

/**
 * Whether `subject` meets every part of `requirement` (kind, all of `permission`,
 * one of `anyPermission`). An empty requirement is granted, including when
 * `subject` is missing. Kind order defaults to equality; pass the host's ladder
 * (for example `isKindAtLeast`) when kinds are cumulative.
 */
export function accessGranted(
  requirement: AccessRequirement,
  subject: AccessSubject | undefined,
  isKindAtLeast: (actual: PrincipalKind, required: PrincipalKind) => boolean = (actual, required) =>
    actual === required,
): boolean {
  if (requirement.kind !== undefined) {
    if (subject?.kind === undefined || !isKindAtLeast(subject.kind, requirement.kind)) {
      return false;
    }
  }
  if (!needsPermissions(requirement)) {
    return true;
  }
  return permissionsSatisfied(requirement, subject?.permissions ?? []);
}

/** Checks the permission parts of a requirement against what a principal was granted. */
export function permissionsSatisfied(requirement: AccessRequirement, granted: readonly string[]): boolean {
  const any = requirement.anyPermission ?? [];
  return (
    requiredPermissions(requirement).every((code) => granted.includes(code)) &&
    (any.length === 0 || any.some((code) => granted.includes(code)))
  );
}
