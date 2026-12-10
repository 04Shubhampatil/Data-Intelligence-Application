import Link from "next/link";
import { BriefcaseBusiness } from "lucide-react";
import { withBase } from "@/lib/base-path";

function FullPageLink({ href, ...props }: React.ComponentProps<"a"> & { href: string }) {
  return <a href={withBase(href)} {...props} />;
}

/** Shared frame for Careers and candidate pages. */
/** `portal`: a signed-in candidate page, so no staff sign-in link and no footer note (the page shows its own). */
export function PublicShell({ children, wide, fullNavigation, portal }: {
  children: React.ReactNode; wide?: boolean; fullNavigation?: boolean; portal?: boolean;
}) {
  const NavigationLink = fullNavigation ? FullPageLink : Link;
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="bg-gradient-to-r from-brand-navy to-primary text-primary-foreground">
        <div className={`mx-auto flex items-center justify-between gap-4 px-4 py-4 ${wide ? "max-w-7xl" : "max-w-6xl"}`}>
          <NavigationLink href="/jobs" className="flex items-center gap-2.5 font-semibold">
            <span className="grid size-9 place-items-center rounded-lg bg-white/15"><BriefcaseBusiness className="size-5" /></span>
            <span className="leading-tight">
              Careers
              <span className="block text-xs font-normal opacity-80">Resource Data · Resource Analytics</span>
            </span>
          </NavigationLink>
          <nav aria-label="Sign in" className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-right text-sm">
            <NavigationLink href="/candidate" className="opacity-90 hover:underline">My dashboard</NavigationLink>
            {!portal && <NavigationLink href="/login" className="opacity-90 hover:underline">Staff sign in</NavigationLink>}
          </nav>
        </div>
      </header>
      <main className={`mx-auto px-4 py-8 ${wide ? "max-w-7xl" : "max-w-6xl"}`}>{children}</main>
      {!portal && (
        <footer className="mx-auto max-w-6xl px-4 pb-8 text-center text-xs text-muted-foreground">
          Applying is free. Nobody is authorised to ask you for money for this application.
        </footer>
      )}
    </div>
  );
}
