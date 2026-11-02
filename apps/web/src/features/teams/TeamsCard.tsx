import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAction } from "@/lib/useAction";
import { createTeam, deleteTeam, renameTeam, useTeams } from "./api";

// Teams route reminders. Members are chosen on the user accounts page
export function TeamsCard() {
  const teams = useTeams();
  const { run, isPending, error } = useAction("teams");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Teams</CardTitle>
        <CardDescription>
          Teams only decide who gets reminder emails; roles decide what people can do. Add people
          to teams on the user accounts page.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y divide-border text-sm">
          {teams.data?.map((t) =>
            editing?.id === t.id ? (
              <li key={t.id} className="flex items-center gap-2 py-2">
                <Input
                  aria-label="Team name"
                  className="w-[220px]"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
                <Button size="sm" disabled={isPending} onClick={() => run(() => renameTeam(t.id, editing.name), () => setEditing(null))}>
                  Save
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
              </li>
            ) : (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="font-medium text-foreground">{t.name}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {t.memberCount} member{t.memberCount === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="space-x-2">
                  <Button size="sm" variant="soft" onClick={() => setEditing({ id: t.id, name: t.name })}>
                    Rename
                  </Button>
                  <Button
                    size="sm"
                    variant="soft-destructive"
                    disabled={isPending}
                    onClick={() => {
                      if (window.confirm(`Delete the team ${t.name}? Its reminders go to everyone until you pick another team.`)) {
                        run(() => deleteTeam(t.id));
                      }
                    }}
                  >
                    Delete
                  </Button>
                </span>
              </li>
            )
          )}
          {teams.data?.length === 0 && <li className="py-2 text-muted-foreground">No teams yet.</li>}
        </ul>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => createTeam(name), () => setName(""));
          }}
        >
          <Input
            aria-label="New team name"
            placeholder="New team name"
            className="w-[220px]"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={isPending}>
            Add team
          </Button>
        </form>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
