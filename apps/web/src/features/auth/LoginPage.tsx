import { Link, Navigate } from "react-router";
import { useCurrentUser } from "./api";
import { LoginForm } from "./components/LoginForm";

const COPY = {
  staff: {
    panelClass: "bg-primary text-primary-foreground",
    mutedClass: "text-primary-foreground/75",
    footClass: "text-primary-foreground/60",
    heading: "OTCBC transforms the Ordinary to Extra-Ordinary",
    body: "OTCBC is a recognized and respected engineering and construction company within the building community and our clients. We are committed to safety, quality and excellence. We combine the strengths of our resources, capabilities, experiences and know-how to build all sizes and project complexities.",
    footer: "Internal use only · Contact IT for access issues",
    switchLink: { to: "/it/login", label: "IT administration sign-in →" },
  },
  it: {
    panelClass: "bg-foreground text-background",
    mutedClass: "text-background/70",
    footClass: "text-background/50",
    heading: "IT Administration",
    body: "Provision staff accounts, manage access, and review sign-in and change activity for the OTCBC Certification Tracker.",
    footer: "Authorised IT personnel only · All activity is logged",
    switchLink: { to: "/login", label: "← Staff sign-in" },
  },
} as const;

// Login page for the main app or the IT portal
export function LoginPage({ portal = "staff" }: { portal?: "staff" | "it" }) {
  const { data: user, isPending } = useCurrentUser();
  if (isPending) return null;
  if (user) return <Navigate to={user.role === "it" ? "/it" : "/"} replace />;
  const copy = COPY[portal];

  return (
    <AuthLayout portal={portal}>
      <LoginForm portal={portal} />
      <Link
        to={copy.switchLink.to}
        className="block text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        {copy.switchLink.label}
      </Link>
    </AuthLayout>
  );
}

// Brand panel + form panel, shared by sign-in, forgot / reset password and invites
export function AuthLayout({
  portal = "staff",
  children,
}: {
  portal?: "staff" | "it";
  children: React.ReactNode;
}) {
  const copy = COPY[portal];
  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-5">
      {/* Brand panel */}
      <div
        className={`relative hidden flex-col justify-between overflow-hidden px-12 py-12 lg:col-span-2 lg:flex ${copy.panelClass}`}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
        />
        <div className="relative inline-block rounded-md bg-white px-4 py-3">
          <img
            src="/ong-teng-logo.png"
            alt="Ong Teng Chong Building Contractor"
            width={220}
            height={44}
            className="h-10 w-auto"
          />
        </div>

        <div className="relative max-w-sm">
          {portal === "it" && (
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-primary">
              IT portal
            </p>
          )}
          <p className="font-display text-3xl font-bold leading-tight">{copy.heading}</p>
          <p className={`mt-4 text-sm leading-relaxed ${copy.mutedClass}`}>{copy.body}</p>
        </div>

        <p className={`relative text-xs ${copy.footClass}`}>{copy.footer}</p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center px-6 py-12 lg:col-span-3">
        <div className="w-full max-w-sm space-y-6">
          <div className="lg:hidden">
            <img
              src="/ong-teng-logo.png"
              alt="Ong Teng Chong Building Contractor"
              width={200}
              height={36}
              className="h-9 w-auto"
            />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
