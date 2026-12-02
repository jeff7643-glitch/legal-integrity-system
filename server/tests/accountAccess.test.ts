import assert from "node:assert/strict";
import test from "node:test";
import {
  createInvitationToken,
  hashInvitationToken,
  isAccountRole,
  isInvitationToken,
  isStaffRole,
  isValidPassword,
  normalizeEmail
} from "../src/accountAccess";

test("staff and complainant roles stay distinct", () => {
  assert.equal(isAccountRole("Administrator"), true);
  assert.equal(isAccountRole("officer"), true);
  assert.equal(isAccountRole("complainant"), true);
  assert.equal(isAccountRole("admin"), false);
  assert.equal(isStaffRole("Administrator"), true);
  assert.equal(isStaffRole("officer"), true);
  assert.equal(isStaffRole("complainant"), false);
});

test("normalizes valid email addresses and rejects malformed values", () => {
  assert.equal(normalizeEmail(" Person@Example.Go.Ke "), "person@example.go.ke");
  assert.equal(normalizeEmail("not-an-email"), null);
  assert.equal(normalizeEmail(null), null);
});

test("invitation tokens are high-entropy base64url strings and hash consistently", () => {
  const token = createInvitationToken();
  assert.equal(isInvitationToken(token), true);
  assert.equal(isInvitationToken("short-token"), false);
  assert.equal(hashInvitationToken(token), hashInvitationToken(token));
  assert.notEqual(hashInvitationToken(token), token);
});

test("password policy requires at least twelve characters", () => {
  assert.equal(isValidPassword("short-pass"), false);
  assert.equal(isValidPassword("long-enough-password"), true);
});
