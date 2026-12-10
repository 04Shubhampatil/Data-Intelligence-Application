import { BrainCircuit, Database, ShieldCheck, Sparkles } from "lucide-react";

const POINTS = [
  { icon: Database, text: "Approved fields only, kept in your own database." },
  { icon: Sparkles, text: "Ask questions like “How many engineers in Kolhapur?” and export the answer." },
  { icon: ShieldCheck, text: "Role-based access and a full audit trail." },
];

function Logo({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="grid size-11 place-items-center rounded-full bg-white/10 ring-1 ring-white/20 backdrop-blur">
        <BrainCircuit className="size-5" />
      </div>
      <span className="text-lg font-bold tracking-tight">Resource Data</span>
    </div>
  );
}

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.08fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[radial-gradient(120%_90%_at_95%_0%,#2563eb_0%,#123a9c_32%,#0b1f4d_68%)] text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
        {/* Soft waves along the bottom edge */}
        <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-44 w-full" viewBox="0 0 800 180" preserveAspectRatio="none" aria-hidden>
          <path d="M0 120 C 160 20, 320 20, 470 95 S 720 175, 800 120 L800 180 L0 180 Z" fill="#0a1a44" opacity="0.85" />
          <path d="M0 150 C 200 90, 380 110, 560 150 S 760 175, 800 160 L800 180 L0 180 Z" fill="#081638" />
        </svg>

        <Logo className="relative" />

        <div className="relative max-w-xl space-y-8">
          <h1 className="text-4xl font-bold leading-[1.15] tracking-tight xl:text-5xl">
            Resource records, synced and searchable in plain language.
          </h1>
          <ul className="space-y-4 text-[15px] text-white/85">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.07] ring-1 ring-white/10">
                  <Icon className="size-[18px] text-brand-orange" />
                </span>
                <span className="pt-1.5 leading-snug">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-2.5 text-sm text-white/70">
          <ShieldCheck className="size-5 text-white/80" />
          Authorized personnel only. All activity is logged.
        </p>
      </aside>

      <main className="relative flex items-center justify-center overflow-hidden bg-[#f4f6fd] p-5 sm:p-10">
        {/* Soft curved shapes behind the card */}
        <div className="pointer-events-none absolute -right-40 -top-48 size-[34rem] rounded-full bg-[radial-gradient(circle,rgba(129,140,248,0.28),transparent_65%)]" aria-hidden />
        <div className="pointer-events-none absolute -bottom-56 -right-24 size-[30rem] rounded-full border-[56px] border-indigo-200/30" aria-hidden />
        <div className="pointer-events-none absolute -left-32 bottom-10 size-72 rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.10),transparent_70%)]" aria-hidden />

        <div className="relative w-full max-w-[34rem]">
          <div className="mb-6 flex justify-center text-brand-navy lg:hidden">
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-full bg-brand-navy text-white shadow-md shadow-blue-950/30">
                <BrainCircuit className="size-5" />
              </div>
              <span className="text-lg font-bold tracking-tight">Resource Data</span>
            </div>
          </div>
          <div className="rounded-[2rem] bg-white/90 px-6 py-10 shadow-[0_24px_60px_-24px_rgba(30,58,138,0.25)] ring-1 ring-white backdrop-blur sm:px-12 sm:py-14">
            {children}
          </div>
          <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground lg:hidden">
            <ShieldCheck className="size-4" />
            Authorized personnel only. All activity is logged.
          </p>
        </div>
      </main>
    </div>
  );
}
