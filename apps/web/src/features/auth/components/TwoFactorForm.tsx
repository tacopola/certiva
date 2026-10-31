import { useState } from "react";
import { useNavigate } from "react-router";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/api";
import { useAuthActions, type TwoFactorStep } from "../api";

// IT login step 2: scan the QR (first time), then enter the code
export function TwoFactorForm({ step, onRestart }: { step: TwoFactorStep; onRestart: () => void }) {
  const navigate = useNavigate();
  const { verifyItCode } = useAuthActions();
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await verifyItCode(code);
      navigate("/it", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          {step.step === "setup" ? "Set up two-factor sign-in" : "Enter your code"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {step.step === "setup"
            ? "Scan this QR code with an authenticator app (Google or Microsoft Authenticator), then enter the 6-digit code it shows. You only do this once."
            : "Open your authenticator app and enter the 6-digit code for OTCBC Tracker."}
        </p>
      </div>

      {step.step === "setup" && (
        <div className="space-y-2 rounded-md border border-border bg-card p-4 text-center">
          <img src={step.qr} alt="Authenticator QR code" className="mx-auto h-44 w-44" />
          <p className="text-xs text-muted-foreground">Can't scan? Enter this key manually:</p>
          <p className="break-all font-mono text-xs font-semibold text-foreground">{step.secret}</p>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="code">6-digit code</Label>
        <Input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          required
          autoFocus
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="font-mono text-lg tracking-widest"
        />
      </div>

      {error && (
        <div className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        {pending ? "Verifying..." : "Verify"}
      </Button>
      <button
        type="button"
        onClick={onRestart}
        className="block text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        ← Use a different account
      </button>
    </form>
  );
}
