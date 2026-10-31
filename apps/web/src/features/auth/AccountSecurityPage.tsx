import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/api";
import {
  disableMfa,
  enableMfa,
  mfaStatusKey,
  regenerateRecoveryCodes,
  startMfaSetup,
  useMfaStatus,
} from "./api";
import { RecoveryCodes } from "./components/RecoveryCodes";

function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-2">
      <Label htmlFor="mfa-code">Code from your authenticator app</Label>
      <Input
        id="mfa-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        required
        placeholder="123456"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="max-w-40 font-mono tracking-widest"
      />
    </div>
  );
}

// Signed-in user's own two-factor settings
export function AccountSecurityPage() {
  const queryClient = useQueryClient();
  const status = useMfaStatus();
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError(null);
    try {
      await action();
      setCode("");
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(false);
    await queryClient.invalidateQueries({ queryKey: mfaStatusKey });
  }

  const s = status.data;

  return (
    <>
      <PageHeader title="Account security" description="Two-factor sign-in for your account." />
      <main className="flex-1 px-8 py-6">
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Two-factor sign-in
              {s && <Badge variant={s.enabled ? "success" : "secondary"}>{s.enabled ? "On" : "Off"}</Badge>}
              {s?.required && <Badge variant="secondary">Required for your account</Badge>}
            </CardTitle>
            <CardDescription>
              After your password, you also enter a 6-digit code from an authenticator app
              (Google or Microsoft Authenticator).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {status.isError && <p className="text-sm text-destructive">{errorMessage(status.error)}</p>}

            {codes ? (
              <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
            ) : s && !s.enabled ? (
              setup ? (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(async () => {
                      setCodes((await enableMfa(code)).recoveryCodes);
                      setSetup(null);
                    });
                  }}
                >
                  <div className="space-y-2 rounded-md border border-border bg-card p-4 text-center">
                    <img src={setup.qr} alt="Authenticator QR code" className="mx-auto h-44 w-44" />
                    <p className="text-xs text-muted-foreground">Can't scan? Enter this key manually:</p>
                    <p className="break-all font-mono text-xs font-semibold">{setup.secret}</p>
                  </div>
                  <CodeField value={code} onChange={setCode} />
                  <Button type="submit" disabled={pending}>
                    {pending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Turn on
                  </Button>
                </form>
              ) : (
                <Button disabled={pending} onClick={() => run(async () => setSetup(await startMfaSetup()))}>
                  Set up two-factor sign-in
                </Button>
              )
            ) : s ? (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  // Two buttons, one code: the one clicked decides
                  const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
                  if (action === "disable") run(() => disableMfa(code).then(() => undefined));
                  else run(async () => setCodes((await regenerateRecoveryCodes(code)).recoveryCodes));
                }}
              >
                <p className="text-sm text-muted-foreground">
                  {s.recoveryCodesLeft} unused recovery code{s.recoveryCodesLeft === 1 ? "" : "s"} left.
                </p>
                <CodeField value={code} onChange={setCode} />
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" value="regenerate" variant="outline" disabled={pending}>
                    Make new recovery codes
                  </Button>
                  {!s.required && (
                    <Button type="submit" value="disable" variant="soft-destructive" disabled={pending}>
                      Turn off
                    </Button>
                  )}
                </div>
              </form>
            ) : null}

            {error && <p className="text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
