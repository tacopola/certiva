import { useState } from "react";
import { Button } from "@/components/ui/button";

// One-time recovery codes, shown once right after they're made
export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");

  function download() {
    const url = URL.createObjectURL(new Blob([text + "\n"], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "recovery-codes.txt" });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="w-full max-w-sm space-y-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Save your recovery codes
        </h1>
        <p className="text-sm text-muted-foreground">
          If you lose your phone, each code signs you in once instead of an authenticator code.
          Keep them somewhere safe: they won't be shown again.
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2 rounded-md border border-border bg-card p-4 font-mono text-sm">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
        <Button type="button" variant="outline" className="flex-1" onClick={download}>
          Download
        </Button>
      </div>
      <Button type="button" className="w-full" onClick={onDone}>
        I've saved them
      </Button>
    </div>
  );
}
