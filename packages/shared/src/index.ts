// Permissions and system roles (target-architecture §6.2). The API checks these
// with requirePermission; the web app only uses them to hide what you can't do

export const PERMISSIONS = [
  "dashboard.read",
  "reports.read",
  "reports.export",
  "employees.read",
  // The full NRIC/FIN (audited reveal)
  "employees.read_sensitive",
  "employees.write",
  "records.read",
  "records.write",
  "records.approve",
  "documents.read",
  "documents.write",
  "assets.read",
  "assets.write",
  "procurement.read",
  "procurement.write",
  "units.manage",
  "compliance_types.manage",
  "requirements.manage",
  // Invite, suspend, roles, teams, MFA reset
  "users.manage",
  "settings.manage",
  "audit.read",
  // Soft delete of any record (Phase 7; until then deletes need the write permission)
  "data.delete",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_KEYS = ["tenant_admin", "user", "viewer"] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

const VIEWER: Permission[] = ["dashboard.read", "reports.read", "reports.export"];

const USER: Permission[] = [
  ...VIEWER,
  "employees.read",
  "employees.read_sensitive",
  "employees.write",
  "records.read",
  "records.write",
  "records.approve",
  "documents.read",
  "documents.write",
  "assets.read",
  "assets.write",
  "procurement.read",
  "procurement.write",
  "units.manage",
];

// Seeded for every tenant and not editable. Their permissions live here, in code,
// so a new permission reaches every tenant without a data migration
export const SYSTEM_ROLES: Record<RoleKey, { name: string; permissions: readonly Permission[] }> = {
  tenant_admin: { name: "Tenant admin", permissions: PERMISSIONS },
  user: { name: "User", permissions: USER },
  viewer: { name: "Viewer", permissions: VIEWER },
};
