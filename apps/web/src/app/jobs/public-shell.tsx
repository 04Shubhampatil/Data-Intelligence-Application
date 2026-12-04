import Link from "next/link";
import { BriefcaseBusiness } from "lucide-react";

/** Plain public frame for the jobs pages (no sign-in, no dashboard navigation). */
export function PublicShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="bg-gradient-to-r from-brand-navy to-primary text-primary-foreground">
        <div className={`mx-auto flex items-center justify-between gap-4 px-4 py-4 ${wide ? "max-w-7xl" : "max-w-6xl"}`}>
          <Link href="/jobs" className="flex items-center gap-2.5 font-semibold">
            <span className="grid size-9 place-items-center rounded-lg bg-white/15"><BriefcaseBusiness className="size-5" /></span>
            <span className="leading-tight">
              Careers
              <span className="block text-xs font-normal opacity-80">Data Intelligence · Resource Analytics</span>
            </span>
          </Link>
          <Link href="/login" className="text-sm opacity-90 hover:underline">Staff sign in</Link>
        </div>
      </header>
      <main className={`mx-auto px-4 py-8 ${wide ? "max-w-7xl" : "max-w-6xl"}`}>{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-8 text-center text-xs text-muted-foreground">
        Applying is free. Nobody is authorised to ask you for money for this application.
      </footer>
    </div>
  );
}
