import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorMessage } from "@/lib/api";
import { settingsKey, updateSettings, useSettings, type TenantSettings } from "./api";

// Whether users and viewers must use two-factor sign-in
export function MfaPolicyCard() {
  const queryClient = useQueryClient();
  const settings = useSettings();
  const [error, setError] = useState<string | null>(null);

  async function change(mfaPolicy: TenantSettings["mfaPolicy"]) {
    setError(null);
    try {
      queryClient.setQueryData(settingsKey, await updateSettings({ mfaPolicy }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Two-factor sign-in</CardTitle>
        <CardDescription>
          Tenant admins always use it. When required, users and viewers set it up at their next
          sign-in.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {settings.data && (
          <Select value={settings.data.mfaPolicy} onValueChange={(v) => change(v as TenantSettings["mfaPolicy"])}>
            <SelectTrigger className="w-[260px]" aria-label="Two-factor for users and viewers">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="optional">Optional for users and viewers</SelectItem>
              <SelectItem value="required">Required for users and viewers</SelectItem>
            </SelectContent>
          </Select>
        )}
        {(error || settings.isError) && (
          <p className="text-sm text-destructive">{error ?? errorMessage(settings.error)}</p>
        )}
      </CardContent>
    </Card>
  );
}
