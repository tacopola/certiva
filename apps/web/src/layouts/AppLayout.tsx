import { Navigate, Outlet } from "react-router";
import {
  BellRing,
  Building2,
  CalendarDays,
  LayoutDashboard,
  ShoppingCart,
  Users,
} from "lucide-react";
import { useCurrentUser } from "@/features/auth/api";
import { canAccess, type Department } from "@/lib/departments";
import { AppShell, type NavItem } from "./AppShell";

const OVERVIEW: NavItem = { to: "/", label: "Overview", icon: LayoutDashboard, end: true };
const CALENDAR: NavItem = { to: "/calendar", label: "Calendar", icon: CalendarDays };
const DEPARTMENTS: { department: Department; item: NavItem }[] = [
  { department: "hr", item: { to: "/hr", label: "Human Resource", icon: Users } },
  {
    department: "administrative",
    item: { to: "/administrative", label: "Administrative", icon: Building2 },
  },
  {
    department: "procurement",
    item: { to: "/procurement", label: "Procurement", icon: ShoppingCart },
  },
];
const REMINDERS: NavItem = { to: "/reminders", label: "Reminder log", icon: BellRing };

// Main app layout (admin, hr). Sends others to their login page
export function AppLayout() {
  const { data: user, isPending } = useCurrentUser();

  if (isPending) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "it") return <Navigate to="/it" replace />;

  // Which departments show depends on lib/departments.ts
  const nav = [
    OVERVIEW,
    CALENDAR,
    ...DEPARTMENTS.filter((d) => canAccess(user.role, d.department)).map((d) => d.item),
    REMINDERS,
  ];

  return (
    <AppShell user={user} nav={nav} loginPath="/login">
      <Outlet />
    </AppShell>
  );
}
