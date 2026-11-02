import { Navigate, Outlet } from "react-router";
import {
  BellRing,
  Building2,
  CalendarDays,
  LayoutDashboard,
  ScrollText,
  Settings,
  ShoppingCart,
  UserCog,
  Users,
} from "lucide-react";
import type { Permission } from "@certiva/shared";
import { can, useCurrentUser } from "@/features/auth/api";
import { AppShell, type NavItem } from "./AppShell";

// Each item shows only with its permission (cosmetic: the API checks)
const NAV: (NavItem & { permission: Permission })[] = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true, permission: "dashboard.read" },
  { to: "/calendar", label: "Calendar", icon: CalendarDays, permission: "records.read" },
  { to: "/hr", label: "Human Resource", icon: Users, permission: "employees.read" },
  { to: "/administrative", label: "Administrative", icon: Building2, permission: "records.read" },
  { to: "/procurement", label: "Procurement", icon: ShoppingCart, permission: "procurement.read" },
  { to: "/reminders", label: "Reminder log", icon: BellRing, permission: "records.read" },
  { to: "/settings", label: "Users & settings", icon: Settings, end: true, permission: "settings.manage" },
  { to: "/settings/users", label: "User accounts", icon: UserCog, permission: "users.manage" },
  { to: "/settings/audit-log", label: "Audit log", icon: ScrollText, permission: "audit.read" },
];

// The app for every role. Sends signed-out visitors to the login page
export function AppLayout() {
  const { data: user, isPending } = useCurrentUser();

  if (isPending) return null;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <AppShell user={user} nav={NAV.filter((item) => can(user, item.permission))}>
      <Outlet />
    </AppShell>
  );
}
