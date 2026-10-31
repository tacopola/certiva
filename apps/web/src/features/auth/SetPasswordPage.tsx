import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/api";
import { acceptInvite, resetPassword } from "./api";
import { AuthLayout } from "./LoginPage";

const COPY = {
  reset: {
    title: "Choose a new password",
    intro: "Every device signed in to your account will be signed out.",
    done: "Your password has been changed. Sign in with it now.",
  },
  invite: {
    title: "Set up your account",
    intro: "Choose the password you'll sign in with.",
    done: "Your account is ready. Sign in to continue.",
  },
} as const;

// The page an emailed link opens: /reset-password?token=… or /accept-invite?token=…
export function SetPasswordPage({ mode }: { mode: "reset" | "invite" }) {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copy = COPY[mode];

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    if (password !== form.get("confirm")) {
      setError("The passwords don't match.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await (mode === "reset" ? resetPassword(token, password) : acceptInvite(token, password));
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(false);
  }

  return (
    <AuthLayout>
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">{copy.title}</h1>
          <p className="text-sm text-muted-foreground">{done ? copy.done : copy.intro}</p>
        </div>
        {!token && <p className="text-sm text-destructive">This link is incomplete. Open it from your email again.</p>}
        {token && !done && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">New password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
                autoFocus
              />
              <p className="text-xs text-muted-foreground">At least 12 characters. A short sentence works well.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">Confirm password</Label>
              <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
            </div>
            {error && (
              <div className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            <Button type="submit" disabled={pending} className="w-full">
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save password
            </Button>
          </form>
        )}
        <Link to="/login" className="block text-xs font-medium text-muted-foreground hover:text-foreground">
          {done ? "Go to sign-in →" : "← Back to sign-in"}
        </Link>
      </div>
    </AuthLayout>
  );
}
