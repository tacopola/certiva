import { NavLink } from "react-router";

export interface PageTab {
  to: string;
  label: string;
}

export function PageHeader({
  title,
  description,
  tabs,
  actions,
}: {
  title: string;
  description?: string;
  // Department sub-pages, shown as tabs
  tabs?: PageTab[];
  actions?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background/95 px-8 pt-5 backdrop-blur print:hidden">
      <div className={`flex items-start justify-between gap-4 ${tabs ? "pb-3" : "pb-5"}`}>
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            {title}
          </h1>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      {tabs && (
        <nav className="-mb-px flex gap-6 overflow-x-auto">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `whitespace-nowrap border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
                  isActive
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
