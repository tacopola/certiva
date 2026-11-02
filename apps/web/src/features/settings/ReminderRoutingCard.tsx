import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTeams } from "@/features/teams/api";
import { errorMessage } from "@/lib/api";
import { settingsKey, updateSettings, useSettings, type TenantSettings } from "./api";

const ROUTES = [
  { key: "employeeTeamId", label: "Employee items", hint: "Employee certificates, work passes, passports" },
  { key: "companyTeamId", label: "Company items", hint: "Company certificates, equipment inspections" },
] as const;

// Which team gets each kind of expiry reminder
export function ReminderRoutingCard() {
  const queryClient = useQueryClient();
  const settings = useSettings();
  const teams = useTeams().data ?? [];
  const [error, setError] = useState<string | null>(null);

  async function change(key: (typeof ROUTES)[number]["key"], value: string) {
    setError(null);
    try {
      const input: Partial<TenantSettings> = { [key]: value === "everyone" ? null : Number(value) };
      queryClient.setQueryData(settingsKey, await updateSettings(input));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reminder emails</CardTitle>
        <CardDescription>
          Who is emailed when something is about to expire. Without a team, every active tenant
          admin and user gets them. Viewers never do.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {settings.data &&
          ROUTES.map((r) => (
            <div key={r.key} className="flex flex-wrap items-center gap-3">
              <div className="w-[260px]">
                <Label htmlFor={r.key}>{r.label}</Label>
                <p className="text-xs text-muted-foreground">{r.hint}</p>
              </div>
              <Select value={String(settings.data[r.key] ?? "everyone")} onValueChange={(v) => change(r.key, v)}>
                <SelectTrigger id={r.key} className="w-[220px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="everyone">Everyone (no team)</SelectItem>
                  {teams.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        {(error || settings.isError) && (
          <p className="text-sm text-destructive">{error ?? errorMessage(settings.error)}</p>
        )}
      </CardContent>
    </Card>
  );
}
