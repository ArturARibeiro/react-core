import type {PermissionCode} from "@zovuh/react-core/access";

/** A permission code no module declares: package tests use fictional ones on purpose. */
export const testPermission = (code: string) => code as PermissionCode;
