import type { ReactNode } from "react";

/**
 * Standard page shell for every top-level page. Enforces the same header
 * layout everywhere: title (serif), subtitle (muted), actions on the right.
 * Content area underneath gets consistent horizontal padding and max width.
 *
 * Usage:
 *   <PageShell title="Quality Improvement Plan" subtitle="..." actions={...}>
 *     ...page content...
 *   </PageShell>
 *
 * Narrower pages (new/edit forms) should pass maxWidth="narrow".
 */
export function PageShell({
  title,
  subtitle,
  actions,
  children,
  maxWidth = "default",
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  /** 'default' = 4xl; 'narrow' = 3xl; 'wide' = 6xl */
  maxWidth?: "default" | "narrow" | "wide";
}) {
  const width =
    maxWidth === "narrow" ? "max-w-3xl" :
    maxWidth === "wide" ? "max-w-6xl" :
    "max-w-4xl";
  return (
    <div className={`mx-auto w-full ${width} px-6 py-7`}>
      <header className="flex items-start justify-between gap-4 mb-5">
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-2xl text-foreground leading-tight">{title}</h1>
          {subtitle && (
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{subtitle}</p>
          )}
        </div>
        {actions && <div className="shrink-0 flex items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
