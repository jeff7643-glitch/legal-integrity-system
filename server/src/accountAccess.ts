import { createHash, randomBytes } from "node:crypto";

export type AccountRole = "Administrator" | "officer" | "complainant";

export function isAccountRole(role: unknown): role is AccountRole {
  return role === "Administrator" || role === "officer" || role === "complainant";
}

export function isStaffRole(role: AccountRole): boolean {
  return role === "Administrator" || role === "officer";
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function isValidPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 12 && value.length <= 1024;
}

export function createInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isInvitationToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
