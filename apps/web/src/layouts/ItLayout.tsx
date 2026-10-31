import { Navigate, Outlet } from "react-router";
import { LayoutDashboard, ScrollText, UserCog } from "lucide-react";
import { useCurrentUser } from "@/features/auth/api";
import { AppShell, type NavItem } from "./AppShell";

const NAV: NavItem[] = [
  { to: "/it", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/it/users", label: "User accounts", icon: UserCog },
  { to: "/it/audit-log", label: "Audit log", icon: ScrollText },
];

// IT portal layout (IT accounts only)
export function ItLayout() {
  const { data: user, isPending } = useCurrentUser();

  if (isPending) return null;
  if (!user) return <Navigate to="/it/login" replace />;
  if (user.role !== "it") return <Navigate to="/" replace />;

  return (
    <AppShell user={user} nav={NAV} portalLabel="IT portal" loginPath="/it/login">
      <Outlet />
    </AppShell>
  );
}
