import { useState } from "react";
import { Link } from "react-router";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/api";
import { forgotPassword } from "./api";
import { AuthLayout } from "./LoginPage";

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await forgotPassword(String(new FormData(e.currentTarget).get("email")));
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(false);
  }

  return (
    <AuthLayout>
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Forgot your password?
          </h1>
          <p className="text-sm text-muted-foreground">
            {sent
              ? "If that email has an account here, a reset link is on its way. It works once and expires in 30 minutes."
              : "Enter your email and we'll send you a link to choose a new password."}
          </p>
        </div>
        {!sent && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
            </div>
            {error && (
              <div className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            <Button type="submit" disabled={pending} className="w-full">
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              Send reset link
            </Button>
          </form>
        )}
        <Link to="/login" className="block text-xs font-medium text-muted-foreground hover:text-foreground">
          ← Back to sign-in
        </Link>
      </div>
    </AuthLayout>
  );
}
