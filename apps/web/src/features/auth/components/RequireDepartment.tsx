import { Navigate } from "react-router";
import { canAccess, type Department } from "@/lib/departments";
import { useSessionUser } from "../api";

// Hides a department from roles that can't use it.
// The API checks this too, this is just for the UI
export function RequireDepartment({
  department,
  children,
}: {
  department: Department;
  children: React.ReactNode;
}) {
  const user = useSessionUser();
  if (!canAccess(user.role, department)) return <Navigate to="/" replace />;
  return children;
}
