import { useEffect, useState } from "react";
import { CircleDot, Wifi, WifiOff, Database } from "lucide-react";
import { api } from "../lib/api";
import { useAppStore } from "../lib/store";
import type { HealthResponse } from "../lib/types";
import { cn } from "../lib/utils";

/**
 * Status bar across the bottom. Shows live API connectivity, corpus
 * version (chunks count stands in for now), and the active jurisdiction
 * in miniature. Polls /health every 60 seconds.
 */
export function StatusBar() {
  const { jurisdiction, mode } = useAppStore();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const h = await api.health();
        if (!cancelled) {
          setHealth(h);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "unreachable");
          setHealth(null);
        }
      }
    };
    void tick();
    const id = setInterval(tick, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const connected = health !== null;

  return (
    <div className="flex h-7 items-center gap-4 border-t border-border bg-muted/40 px-3 text-[11px] text-muted-foreground">
      <span className="flex items-center gap-1.5">
        {connected ? (
          <Wifi className="h-3 w-3 text-high" />
        ) : (
          <WifiOff className="h-3 w-3 text-muted-foreground" />
        )}
        <span>{connected ? "API reachable" : error ?? "API unreachable"}</span>
      </span>

      {health && (
        <span className="flex items-center gap-1.5">
          <Database className="h-3 w-3" />
          <span>
            {health.chunks_ingested} chunks · v{health.version}
          </span>
        </span>
      )}

      <span className="ml-auto flex items-center gap-1.5">
        <CircleDot
          className={cn(
            "h-2.5 w-2.5",
            mode === "online" ? "text-high" : "text-muted-foreground",
          )}
        />
        <span>{mode === "online" ? "Online" : "Offline"}</span>
        {jurisdiction && (
          <span className="ml-2 rounded border border-border bg-background px-1.5 py-[1px] font-medium text-foreground">
            {jurisdiction}
          </span>
        )}
      </span>
    </div>
  );
}
