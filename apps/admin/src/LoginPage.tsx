import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@certiva/ui/api";
import { Button } from "@certiva/ui/button";
import { Input } from "@certiva/ui/input";
import { Label } from "@certiva/ui/label";
import { meKey, type Admin, type SignInStep } from "./api";

// Password, then always a TOTP code (set up on the first sign-in)
export function LoginPage() {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<SignInStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      if (!step) {
        setStep(
          await api<SignInStep>("/auth/login", {
            method: "POST",
            body: { email: form.get("email"), password: form.get("password") },
          })
        );
      } else {
        const admin = await api<Admin>("/auth/mfa/verify", { method: "POST", body: { code: form.get("code") } });
        queryClient.clear();
        queryClient.setQueryData(meKey, admin);
      }
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(false);
  }

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-12">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Certiva</p>
          <h1 className="font-display text-2xl font-bold">
            {!step ? "Service admin sign-in" : step.step === "setup" ? "Set up two-factor sign-in" : "Enter your code"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {!step
              ? "For the Certiva team. Every action is logged."
              : step.step === "setup"
                ? "Scan the QR code with an authenticator app, then enter the 6-digit code."
                : "Open your authenticator app and enter the 6-digit code."}
          </p>
        </div>
        {!step ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
          </>
        ) : (
          <>
            {step.step === "setup" && (
              <div className="space-y-2 rounded-md border border-border bg-card p-4 text-center">
                <img src={step.qr} alt="Authenticator QR code" className="mx-auto h-44 w-44" />
                <p className="break-all font-mono text-xs font-semibold">{step.secret}</p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="code">6-digit code</Label>
              <Input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                autoFocus
                className="font-mono text-lg tracking-widest"
              />
            </div>
          </>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending} className="w-full">
          {step ? "Verify" : "Continue"}
        </Button>
        {step && (
          <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => setStep(null)}>
            ← Start again
          </button>
        )}
      </form>
    </main>
  );
}
