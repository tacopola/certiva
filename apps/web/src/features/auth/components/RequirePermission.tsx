import { Navigate } from "react-router";
import type { Permission } from "@certiva/shared";
import { can, useSessionUser } from "../api";

// Hides pages you can't use. The API checks this too; this is just for the UI
export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission;
  children: React.ReactNode;
}) {
  if (!can(useSessionUser(), permission)) return <Navigate to="/" replace />;
  return children;
}
