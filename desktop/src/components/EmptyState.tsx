import type { ReactNode } from "react";

/**
 * Shared empty-state card. Icon + title + one warm-and-professional line +
 * optional primary action. Used by every list view when there's nothing to
 * show, and by filter-mode empty states too.
 *
 * Voice calibration for the message: direct, warm, educator-respectful.
 * One sentence at most. No "oops" or cutesy phrasing. No stock
 * encouragement. Say what the user could do next in plain words.
 */
export function EmptyState({
  icon: Icon,
  title,
  message,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border p-10 text-center">
      <Icon className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
      <div className="font-medium text-foreground">{title}</div>
      <div className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto leading-relaxed">
        {message}
      </div>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
