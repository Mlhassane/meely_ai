export type Role = "ceo" | "admin" | "member";

export type Permission =
  | "company:read"
  | "company:write"
  | "agents:read"
  | "agents:write"
  | "knowledge:read"
  | "knowledge:write"
  | "missions:create"
  | "missions:approve"
  | "boardroom:convene"
  | "approvals:decide"
  | "integrations:manage";

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ceo: [
    "company:read",
    "company:write",
    "agents:read",
    "agents:write",
    "knowledge:read",
    "knowledge:write",
    "missions:create",
    "missions:approve",
    "boardroom:convene",
    "approvals:decide",
    "integrations:manage",
  ],
  admin: [
    "company:read",
    "agents:read",
    "knowledge:read",
    "knowledge:write",
    "missions:create",
    "boardroom:convene",
  ],
  member: ["company:read", "agents:read", "knowledge:read", "missions:create"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
