import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { statusLabel } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSessionUser } from "@/features/auth/api";
import { useComplianceItems, type ComplianceItem } from "@/features/compliance/api";
import { KIND_LABELS, pageFor } from "@/features/compliance/labels";
import {
  CATEGORIES,
  useAllProcurementItems,
  type ProcurementItem,
} from "@/features/procurement/api";
import { canAccess } from "@/lib/departments";

interface CalendarEvent {
  key: string;
  date: string; // YYYY-MM-DD
  title: string;
  detail: string;
  group: "certificates" | "people" | "machines" | "procurement";
  tone: "expired" | "soon" | "valid" | "delivery" | "late";
  to: string;
}

const GROUPS = {
  all: "Everything",
  certificates: "Certificates",
  people: "Work passes & passports",
  machines: "Equipment / machine inspections",
  procurement: "Procurement deliveries",
} as const;

const TONE_CLASS: Record<CalendarEvent["tone"], string> = {
  expired: "bg-destructive/15 text-destructive border-destructive/30",
  soon: "bg-warning/20 text-warning-foreground border-warning/40",
  valid: "bg-success/10 text-success border-success/25",
  delivery: "bg-accent text-accent-foreground border-primary/25",
  late: "bg-destructive/15 text-destructive border-destructive/30",
};

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function fromCompliance(i: ComplianceItem): CalendarEvent {
  const group =
    i.kind === "equipment_inspection"
      ? "machines"
      : i.kind === "work_pass" || i.kind === "passport"
        ? "people"
        : "certificates";
  return {
    key: `${i.kind}-${i.id}`,
    date: i.expiryDate,
    title: i.holder ? `${i.title} — ${i.holder}` : i.title,
    detail: `${KIND_LABELS[i.kind]} · ${statusLabel(i.status)}`,
    group,
    tone: i.status === "expired" ? "expired" : i.status === "expiring_soon" ? "soon" : "valid",
    to: pageFor(i),
  };
}

function fromProcurement(i: ProcurementItem): CalendarEvent {
  return {
    key: `procurement-${i.id}`,
    date: i.requiredBy!,
    title: `${i.description}${i.project ? ` — ${i.project.code}` : ""}`,
    detail: `${CATEGORIES[i.category].label} procurement · required by${i.late ? " · LATE" : ""}`,
    group: "procurement",
    tone: i.late ? "late" : "delivery",
    to: `/procurement/${i.category}`,
  };
}

// Month view of all expiry, inspection and needed-by dates
export function CalendarPage() {
  const user = useSessionUser();
  const withProcurement = canAccess(user.role, "procurement");
  const compliance = useComplianceItems();
  const procurement = useAllProcurementItems(withProcurement);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => dayKey(new Date()));
  const [group, setGroup] = useState<keyof typeof GROUPS>("all");

  const eventsByDay = useMemo(() => {
    const events = [
      ...(compliance.data ?? []).map(fromCompliance),
      ...(procurement.data ?? [])
        .filter((i) => i.requiredBy && i.status !== "delivered" && i.status !== "cancelled")
        .map(fromProcurement),
    ].filter((e) => group === "all" || e.group === group);
    const map = new Map<string, CalendarEvent[]>();
    for (const e of events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [compliance.data, procurement.data, group]);

  // 6 weeks, starting on the Monday on or before the 1st
  const days = useMemo(() => {
    const start = new Date(month);
    start.setDate(1 - ((month.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [month]);

  const today = dayKey(new Date());
  const shift = (months: number) =>
    setMonth(new Date(month.getFullYear(), month.getMonth() + months, 1));
  const selectedEvents = eventsByDay.get(selected) ?? [];
  const error = compliance.error ?? procurement.error;

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Expiries, inspections and procurement deliveries by date."
      />
      <main className="flex-1 space-y-6 px-8 py-6">
        {error ? (
          <LoadError error={error} />
        ) : !compliance.data || (withProcurement && !procurement.data) ? (
          <TableSkeleton rows={6} cols={7} />
        ) : (
          <>
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Previous month"
                    onClick={() => shift(-1)}
                  >
                    <ChevronLeft />
                  </Button>
                  <CardTitle className="min-w-[170px] text-center text-lg">
                    {month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
                  </CardTitle>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Next month"
                    onClick={() => shift(1)}
                  >
                    <ChevronRight />
                  </Button>
                  <Button
                    variant="soft"
                    onClick={() => {
                      const now = new Date();
                      setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                      setSelected(today);
                    }}
                  >
                    Today
                  </Button>
                </div>
                <Select value={group} onValueChange={(v) => setGroup(v as keyof typeof GROUPS)}>
                  <SelectTrigger className="w-[260px]" aria-label="Show">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(GROUPS)
                      .filter(([value]) => value !== "procurement" || withProcurement)
                      .map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 border-l border-t border-border text-sm">
                  {WEEKDAYS.map((d) => (
                    <div
                      key={d}
                      className="border-b border-r border-border bg-muted/40 px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                    >
                      {d}
                    </div>
                  ))}
                  {days.map((d) => {
                    const key = dayKey(d);
                    const events = eventsByDay.get(key) ?? [];
                    const inMonth = d.getMonth() === month.getMonth();
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelected(key)}
                        className={`min-h-[104px] border-b border-r border-border p-1.5 text-left align-top transition-colors hover:bg-accent/40 ${
                          inMonth ? "bg-card" : "bg-muted/30 text-muted-foreground"
                        } ${selected === key ? "ring-2 ring-inset ring-primary" : ""}`}
                      >
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                            key === today ? "bg-primary text-primary-foreground" : ""
                          }`}
                        >
                          {d.getDate()}
                        </span>
                        <div className="mt-1 space-y-1">
                          {events.slice(0, 3).map((e) => (
                            <div
                              key={e.key}
                              title={`${e.title} — ${e.detail}`}
                              className={`truncate rounded-sm border px-1.5 py-0.5 text-[11px] font-medium ${TONE_CLASS[e.tone]}`}
                            >
                              {e.title}
                            </div>
                          ))}
                          {events.length > 3 && (
                            <div className="px-1 text-[11px] font-semibold text-muted-foreground">
                              +{events.length - 3} more
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  {[
                    ["expired", "Expired / overdue"],
                    ["soon", "Expiring within 30 days"],
                    ["valid", "Expiry date (valid)"],
                    ...(withProcurement ? [["delivery", "Procurement required by"]] : []),
                  ].map(([tone, label]) => (
                    <span key={tone} className="flex items-center gap-1.5">
                      <span
                        className={`h-3 w-3 rounded-sm border ${TONE_CLASS[tone as CalendarEvent["tone"]]}`}
                      />
                      {label}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {new Date(`${selected}T00:00:00`).toLocaleDateString("en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </CardTitle>
                <CardDescription>
                  {selectedEvents.length} item{selectedEvents.length === 1 ? "" : "s"} on this day.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {selectedEvents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing due on this day.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {selectedEvents.map((e) => (
                      <li key={e.key} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{e.title}</p>
                          <p className="text-xs text-muted-foreground">{e.detail}</p>
                        </div>
                        <Link
                          to={e.to}
                          className="shrink-0 text-sm font-semibold text-primary hover:underline"
                        >
                          Open →
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </>
  );
}
