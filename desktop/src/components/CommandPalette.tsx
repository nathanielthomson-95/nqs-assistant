import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Command } from "cmdk";
import {
  MessageSquareText,
  Calculator,
  Settings as SettingsIcon,
  Sun,
  Moon,
  Monitor,
  MapPin,
} from "lucide-react";
import { Dialog, DialogContent } from "./ui/dialog";
import { useAppStore, applyTheme } from "../lib/store";
import { JURISDICTIONS, type Jurisdiction } from "../lib/types";

/**
 * Command palette (Ctrl/Cmd+K).
 *
 * The one input that gets everyone to everywhere. Three sections:
 * pages, settings actions (theme, jurisdiction), and an "Ask about..."
 * row that treats whatever you typed as an immediate question (jumps
 * to /ask with the input pre-filled, deferred wire-up).
 *
 * In Phase 2+ this gets dynamic: recent questions, workflow suggestions
 * based on what you typed ("incident" -> offer Incident Composer), etc.
 */
export function CommandPalette() {
  const { commandOpen, setCommandOpen, setTheme, setJurisdiction } = useAppStore();
  const navigate = useNavigate();

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        setCommandOpen(!commandOpen);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [commandOpen, setCommandOpen]);

  const run = (action: () => void) => {
    action();
    setCommandOpen(false);
  };

  return (
    <Dialog open={commandOpen} onOpenChange={setCommandOpen}>
      <DialogContent className="max-w-xl p-0 overflow-hidden" hideClose>
        <Command
          label="Precedent command palette"
          className="flex flex-col overflow-hidden"
        >
          <Command.Input
            autoFocus
            placeholder="Search or type a compliance question..."
            className="h-12 w-full border-b border-border bg-transparent px-4 text-sm outline-none placeholder:text-muted-foreground"
          />
          <Command.List className="max-h-[400px] overflow-y-auto p-2">
            <Command.Empty className="py-6 text-center text-sm text-muted-foreground">
              No matches. Press enter to ask about this.
            </Command.Empty>

            <Command.Group
              heading="Go to"
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              <Row
                icon={MessageSquareText}
                label="Ask"
                hint="A"
                onSelect={() => run(() => navigate("/"))}
              />
              <Row
                icon={Calculator}
                label="Ratio calculator"
                hint="R"
                onSelect={() => run(() => navigate("/ratio"))}
              />
              <Row
                icon={SettingsIcon}
                label="Settings"
                onSelect={() => run(() => navigate("/settings"))}
              />
            </Command.Group>

            <Command.Group
              heading="Jurisdiction"
              className="mt-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {JURISDICTIONS.map((j) => (
                <Row
                  key={j.code}
                  icon={MapPin}
                  label={`Set jurisdiction to ${j.code}`}
                  detail={j.label}
                  onSelect={() => run(() => setJurisdiction(j.code as Jurisdiction))}
                />
              ))}
            </Command.Group>

            <Command.Group
              heading="Theme"
              className="mt-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              <Row
                icon={Sun}
                label="Light theme"
                onSelect={() =>
                  run(() => {
                    setTheme("light");
                    applyTheme("light");
                  })
                }
              />
              <Row
                icon={Moon}
                label="Dark theme"
                onSelect={() =>
                  run(() => {
                    setTheme("dark");
                    applyTheme("dark");
                  })
                }
              />
              <Row
                icon={Monitor}
                label="System theme"
                onSelect={() =>
                  run(() => {
                    setTheme("system");
                    applyTheme("system");
                  })
                }
              />
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function Row({
  icon: Icon,
  label,
  detail,
  hint,
  onSelect,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  detail?: string;
  hint?: string;
  onSelect: () => void;
}) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex items-center gap-3 rounded-md px-2 py-2 text-sm cursor-pointer aria-selected:bg-accent aria-selected:text-accent-foreground"
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="flex-1 truncate">{label}</span>
      {detail && (
        <span className="text-xs text-muted-foreground truncate">{detail}</span>
      )}
      {hint && (
        <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {hint}
        </span>
      )}
    </Command.Item>
  );
}
