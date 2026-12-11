import {describe, expect, it} from "vitest";

import {isKindAtLeast, testPermission} from "@zovuh/react-core/testing";

import {accessGranted} from "./AccessRequirement.js";

const view = testPermission("news.view");
const publish = testPermission("news.publish");

describe("accessGranted", () => {
  it("grants an empty requirement to an anonymous subject", () => {
    expect(accessGranted({}, undefined)).toBe(true);
  });

  it("requires every permission and at least one of anyPermission", () => {
    const requirement = {permission: view, anyPermission: [view, publish]};

    expect(accessGranted(requirement, {permissions: [view]})).toBe(true);
    expect(accessGranted(requirement, {permissions: [publish]})).toBe(false);
    expect(accessGranted(requirement, {permissions: []})).toBe(false);
    expect(accessGranted(requirement, undefined)).toBe(false);
  });

  it("treats kinds as equal unless the host passes a ladder", () => {
    expect(accessGranted({kind: "admin"}, {kind: "admin"})).toBe(true);
    expect(accessGranted({kind: "admin"}, {kind: "user"})).toBe(false);
    expect(accessGranted({kind: "admin"}, {kind: "user"}, isKindAtLeast)).toBe(false);
    expect(accessGranted({kind: "user"}, {kind: "admin"}, isKindAtLeast)).toBe(true);
  });

  it("demands kind and permissions together", () => {
    const requirement = {kind: "admin" as const, permission: [view, publish]};

    expect(accessGranted(requirement, {kind: "admin", permissions: [view, publish]}, isKindAtLeast)).toBe(true);
    expect(accessGranted(requirement, {kind: "admin", permissions: [view]}, isKindAtLeast)).toBe(false);
    expect(accessGranted(requirement, {kind: "user", permissions: [view, publish]}, isKindAtLeast)).toBe(false);
  });
});
