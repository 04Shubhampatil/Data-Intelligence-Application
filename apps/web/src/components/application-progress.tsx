export function ApplicationProgress({ percent }: { percent: number }) {
  const value = Math.min(100, Math.max(0, Math.round(percent)));
  return (
    <div className="flex min-w-28 items-center gap-2.5">
      <div
        role="progressbar"
        aria-label="Application completion"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${value}%` }} />
      </div>
      <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">{value}%</span>
    </div>
  );
}

const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

export const applicationDateTime = (value: Date | null | undefined) => value ? dateTime.format(value) : "—";

export function ApplicationFacts({ facts }: { facts: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {facts.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="break-words text-sm font-medium">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
