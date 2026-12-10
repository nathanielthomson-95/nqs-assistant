import { NavLink } from "react-router-dom";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import {
  AskIcon,
  RatioIcon,
  ObservationIcon,
  ReflectionIcon,
  QipIcon,
  ScenariosIcon,
  PolicyIcon,
  DecisionsIcon,
  IncidentIcon,
  QualificationIcon,
  SelfAssessIcon,
  SettingsIcon,
  SearchIcon,
  OnlineStatusIcon,
} from "../lib/icons";
import { Kbd } from "./ui/kbd";
import { useAppStore } from "../lib/store";
import { cn } from "../lib/utils";

/**
 * Left sidebar. Workspace identity at the top, nav in the middle, status
 * at the bottom. Collapses to icon-only via the chevron toggle.
 *
 * Nav items for v2+ features are shown with a dim style and a "soon"
 * label rather than hidden, so returning users see where things are
 * going and the shape of the product reads whole.
 */

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  shortcut?: string;
  comingSoon?: boolean;
}

const PRIMARY_ITEMS: NavItem[] = [
  { to: "/", label: "Ask", icon: AskIcon, shortcut: "A" },
  { to: "/ratio", label: "Ratio", icon: RatioIcon, shortcut: "R" },
  { to: "/observations", label: "Observations", icon: ObservationIcon, shortcut: "O" },
  { to: "/reflections", label: "Reflections", icon: ReflectionIcon, shortcut: "J" },
];

const WORKFLOW_ITEMS: NavItem[] = [
  { to: "/qip", label: "QIP", icon: QipIcon, shortcut: "Q" },
  { to: "/scenarios", label: "Scenarios", icon: ScenariosIcon, comingSoon: true },
  { to: "/policies", label: "Policies", icon: PolicyIcon, comingSoon: true },
  { to: "/log", label: "Decision log", icon: DecisionsIcon, comingSoon: true },
];

const COMPLIANCE_ITEMS: NavItem[] = [
  { to: "/incidents", label: "Incidents", icon: IncidentIcon, comingSoon: true },
  { to: "/qualifications", label: "Qualifications", icon: QualificationIcon, comingSoon: true },
  { to: "/self-assessment", label: "Self-assessment", icon: SelfAssessIcon, comingSoon: true },
];

export function Sidebar() {
  const { sidebarCollapsed, setSidebarCollapsed, setCommandOpen, jurisdiction, mode } =
    useAppStore();
  const collapsed = sidebarCollapsed;

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width]",
        collapsed ? "w-14" : "w-60",
      )}
    >
      {/* Brand */}
      <div className="flex h-14 items-center gap-2.5 px-3 shrink-0">
        <img
          src="/brand-icon.png"
          alt="Precedent"
          className="h-8 w-8 rounded-md shrink-0 bg-sidebar-foreground/10 p-0.5"
        />
        {!collapsed && (
          <div className="flex-1 min-w-0">
            <div className="font-serif text-base leading-tight text-sidebar-foreground">Precedent</div>
            <div className="text-[10px] text-sidebar-muted-foreground leading-tight truncate">
              Compliance interpreter
            </div>
          </div>
        )}
      </div>

      <div className="h-px bg-sidebar-border" />

      {/* Command palette launcher */}
      <button
        type="button"
        onClick={() => setCommandOpen(true)}
        className={cn(
          "mx-2 my-2 flex items-center gap-2 rounded-md border border-sidebar-border bg-sidebar-accent/40 hover:bg-sidebar-accent text-xs text-sidebar-muted-foreground hover:text-sidebar-foreground transition-colors",
          collapsed ? "h-8 w-8 mx-auto justify-center" : "h-8 px-2",
        )}
        title="Search and commands (Ctrl+K)"
      >
        <SearchIcon className="h-3.5 w-3.5 shrink-0" />
        {!collapsed && (
          <>
            <span className="flex-1 text-left">Search</span>
            <Kbd className="bg-sidebar-accent/60 text-sidebar-foreground border-sidebar-border">Ctrl K</Kbd>
          </>
        )}
      </button>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 pb-2 space-y-4">
        <NavSection title="Workspace" collapsed={collapsed} items={PRIMARY_ITEMS} />
        <NavSection title="Workflows" collapsed={collapsed} items={WORKFLOW_ITEMS} />
        <NavSection title="Compliance" collapsed={collapsed} items={COMPLIANCE_ITEMS} />
      </nav>

      <div className="h-px bg-sidebar-border" />

      {/* Status strip + collapse toggle */}
      <div className="p-2 space-y-1">
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            cn(
              "flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors",
              collapsed && "justify-center",
              isActive
                ? "bg-sidebar-accent text-sidebar-foreground font-medium"
                : "text-sidebar-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
            )
          }
          title="Settings"
        >
          <SettingsIcon className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Settings</span>}
        </NavLink>

        {!collapsed && (
          <div className="px-2 py-1.5 text-[10px] text-sidebar-muted-foreground flex items-center gap-2">
            <span className="rounded border border-sidebar-border/80 px-1.5 py-0.5 font-medium text-sidebar-foreground">
              {jurisdiction ?? "No jurisdiction"}
            </span>
            <span className="flex items-center gap-1">
              <OnlineStatusIcon
                className={cn(
                  "h-2.5 w-2.5",
                  mode === "online" ? "text-high" : "text-sidebar-muted-foreground",
                )}
              />
              {mode}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => setSidebarCollapsed(!collapsed)}
          className={cn(
            "flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-sidebar-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground w-full",
            collapsed && "justify-center",
          )}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <ChevronsRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronsLeft className="h-4 w-4" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}

function NavSection({
  title,
  items,
  collapsed,
}: {
  title: string;
  items: NavItem[];
  collapsed: boolean;
}) {
  return (
    <div>
      {!collapsed && (
        <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-sidebar-muted-foreground font-medium">
          {title}
        </div>
      )}
      <div className="space-y-0.5">
        {items.map((item) => (
          <NavItemRow key={item.to} item={item} collapsed={collapsed} />
        ))}
      </div>
    </div>
  );
}

function NavItemRow({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const { icon: Icon, label, to, comingSoon, shortcut } = item;

  if (comingSoon) {
    return (
      <div
        className={cn(
          "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-sidebar-muted-foreground/60 cursor-not-allowed",
          collapsed && "justify-center",
        )}
        title={`${label} (coming in a later phase)`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && (
          <>
            <span className="flex-1 truncate">{label}</span>
            <span className="text-[9px] uppercase tracking-wider">soon</span>
          </>
        )}
      </div>
    );
  }

  return (
    <NavLink
      to={to}
      end={to === "/"}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
          collapsed && "justify-center",
          isActive
            ? "bg-sidebar-accent text-sidebar-foreground font-medium"
            : "text-sidebar-foreground/85 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
        )
      }
      title={label}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {!collapsed && (
        <>
          <span className="flex-1 truncate">{label}</span>
          {shortcut && <Kbd className="bg-sidebar-accent/60 text-sidebar-foreground border-sidebar-border">{shortcut}</Kbd>}
        </>
      )}
    </NavLink>
  );
}
