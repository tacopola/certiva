import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { LogOut, ShieldCheck, type LucideIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { useAuthActions, type CurrentUser } from "@/features/auth/api";
import { ROLE_LABELS } from "@/features/users/api";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  // Only highlight on an exact match (for "/")
  end?: boolean;
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Sidebar + page frame
export function AppShell({
  user,
  nav,
  children,
}: {
  user: CurrentUser;
  nav: NavItem[];
  children: React.ReactNode;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { logout } = useAuthActions();

  async function handleLogout(e: React.FormEvent) {
    e.preventDefault();
    await logout();
    navigate("/login", { replace: true });
  }

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-sm px-3 py-2 text-sm font-semibold transition-colors ${
      isActive
        ? "bg-primary text-primary-foreground shadow-sm"
        : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-accent-foreground"
    }`;

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 flex w-64 flex-col border-r border-sidebar-border bg-sidebar print:hidden">
        <div className="px-5 py-5">
          <img
            src="/ong-teng-logo.png"
            alt="Ong Teng Chong Building Contractor"
            width={220}
            height={38}
            className="h-9 w-auto"
          />
        </div>

        <Separator className="bg-sidebar-border" />

        <nav className="flex-1 space-y-1 px-3 py-4">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={navItemClass}>
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <Separator className="bg-sidebar-border" />

        <div className="flex items-center gap-3 px-4 py-4">
          <Avatar className="h-9 w-9">
            <AvatarFallback className="bg-primary text-primary-foreground">
              {initials(user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
            <p className="truncate text-[11px] uppercase tracking-wide text-sidebar-foreground/50">
              {ROLE_LABELS[user.role]}
            </p>
          </div>
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-accent-foreground"
            title="Account security"
          >
            <Link to="/account" aria-label="Account security">
              <ShieldCheck className="h-4 w-4" />
            </Link>
          </Button>
          <form onSubmit={handleLogout}>
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-accent-foreground"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </aside>

      <div className="ml-64 flex flex-1 flex-col print:ml-0">
        <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
      </div>
    </div>
  );
}
