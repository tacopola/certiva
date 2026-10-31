interface ComplianceBarProps {
  valid: number;
  expiringSoon: number;
  expired: number;
}

export function ComplianceBar({ valid, expiringSoon, expired }: ComplianceBarProps) {
  const total = valid + expiringSoon + expired;
  const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);
  const validPct = pct(valid);
  const expiringPct = pct(expiringSoon);
  const expiredPct = pct(expired);

  return (
    <div>
      <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted shadow-[inset_0_1px_2px_rgb(15,23,42,0.06)]">
        {validPct > 0 && (
          <div className="h-full bg-success transition-all" style={{ width: `${validPct}%` }} />
        )}
        {expiringPct > 0 && (
          <div className="h-full bg-warning transition-all" style={{ width: `${expiringPct}%` }} />
        )}
        {expiredPct > 0 && (
          <div className="h-full bg-destructive transition-all" style={{ width: `${expiredPct}%` }} />
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
        <span className="flex items-center gap-2 font-medium text-foreground">
          <span className="h-2.5 w-2.5 rounded-full bg-success" />
          Valid — {valid} <span className="text-muted-foreground">({validPct.toFixed(0)}%)</span>
        </span>
        <span className="flex items-center gap-2 font-medium text-foreground">
          <span className="h-2.5 w-2.5 rounded-full bg-warning" />
          Expiring soon — {expiringSoon}{" "}
          <span className="text-muted-foreground">({expiringPct.toFixed(0)}%)</span>
        </span>
        <span className="flex items-center gap-2 font-medium text-foreground">
          <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
          Expired — {expired} <span className="text-muted-foreground">({expiredPct.toFixed(0)}%)</span>
        </span>
      </div>
    </div>
  );
}
