"use client";

import { useEffect, useMemo, useState } from "react";
import { CURRENT_SEASON } from "@/lib/season";

import Leaderboard from "./Leaderboard";
import { LeaderboardProvider } from "../../app/leaderboards/context/LeaderboardContext";
import useAvailableYears from "./useAvailableYears";
import useR2Live from "./useR2Live";

const DEFAULT_YEAR = CURRENT_SEASON;

// Leaderboards JSONs live under: data/leaderboards/* in the R2 bucket.
// In production, always go through the Pages Function at /r2/*.
// In local dev (next dev), Pages Functions do NOT run, so we must hit the
// bucket's public r2.dev URL directly.
function getLeaderboardsR2Base() {
  // Optional override if you ever want to change it
  if (process.env.NEXT_PUBLIC_LEADERBOARDS_R2_PROXY_BASE) {
    return process.env.NEXT_PUBLIC_LEADERBOARDS_R2_PROXY_BASE; // e.g. "/r2" or full public URL
  }

  if (typeof window !== "undefined" && window.location.hostname === "localhost") {
    // `npm run proxy` serves the site on :8788 and makes the Pages /r2
    // function available locally. This also avoids requiring public-bucket
    // CORS for browser requests.
    if (window.location.port === "8788") return "/r2";

    // Local dev: use public bucket URL
    return (
      process.env.NEXT_PUBLIC_R2_PUBLIC_BASE ||
      "https://pub-b20eaa361fb04ee5afea1a9cf22eeb57.r2.dev"
    );
  }

  return "/r2";
}

function safeArray(v) {
  return Array.isArray(v) ? v : [];
}

function extractYearBlock(payload, year) {
  if (!payload || typeof payload !== "object") return null;
  const y = String(year);
  const maybeWrapped =
    (payload?.[y] && typeof payload[y] === "object" ? payload[y] : null) ||
    (payload?.[Number(y)] && typeof payload[Number(y)] === "object" ? payload[Number(y)] : null);
  return maybeWrapped || payload;
}

function stripUpdatedAt(obj) {
  if (!obj || typeof obj !== "object") return obj;
  // Avoid mutating the original object (hooks/cache)
  const out = { ...obj };
  delete out.updatedAt;
  return out;
}

function formatDateTime(dt) {
  if (!dt) return "";
  try {
    const parsed = new Date(dt);
    if (Number.isNaN(parsed.getTime())) return String(dt);
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(parsed);
  } catch {
    return String(dt);
  }
}

function latestUpdatedAt(yearBlock) {
  if (!yearBlock || typeof yearBlock !== "object") return null;
  const candidates = [
    yearBlock.updatedAt,
    ...Object.values(yearBlock).map((mode) => mode?.updatedAt),
  ]
    .filter(Boolean)
    .map((value) => ({ value, time: new Date(value).getTime() }))
    .filter(({ time }) => Number.isFinite(time));

  candidates.sort((a, b) => b.time - a.time);
  return candidates[0]?.value || null;
}

export default function LeaderboardsClient() {
  // IMPORTANT: Client Components still render on the server for the initial HTML.
  // If we compute a different base URL on the client during hydration (e.g. localhost
  // choosing the public R2 dev domain), React will throw a hydration mismatch.
  // Start with "/r2" (server-safe) and then swap after mount.
  const [r2Base, setR2Base] = useState("/r2");
  const [mounted, setMounted] = useState(false);
  const [historicalYearBlocks, setHistoricalYearBlocks] = useState({});
  const [playerRecords, setPlayerRecords] = useState(null);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState("");
  const [leaderboardView, setLeaderboardView] = useState("leaderboards");

  useEffect(() => {
    setMounted(true);
    setR2Base(getLeaderboardsR2Base());
  }, []);

  const DATA_BASE = useMemo(() => {
    const b = String(r2Base || "/r2").replace(/\/$/, "");
    return `${b}/data/leaderboards`;
  }, [r2Base]);

  const { years, loading: yearsLoading } = useAvailableYears({
    basePath: DATA_BASE,
    fromYear: 2023,
    toYear: DEFAULT_YEAR,
  });

  const initialYear = useMemo(() => {
    // Prefer latest discovered year; fall back to current year
    if (Array.isArray(years) && years.length) return years[0];
    return DEFAULT_YEAR;
  }, [years]);

  // Navbar expects a { year: "2025", mode: "...", filterType, filterValue } object
  const [current, setCurrent] = useState(() => ({
    year: String(initialYear),
    mode: "",
    filterType: "all",
    filterValue: null,
  }));

  // Keep year synced with available years.
  useEffect(() => {
    setCurrent((c) => ({ ...c, year: String(initialYear) }));
  }, [initialYear]);

  const yearStr = current.year;

  useEffect(() => {
    let ignore = false;
    if (!mounted || !yearStr) return undefined;
    setRecordsLoading(true);
    setRecordsError("");
    fetch(`${DATA_BASE}/player_records_${yearStr}.json?v=${Date.now()}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status === 404 ? `Player records have not been generated for ${yearStr} yet.` : `Player records returned ${response.status}.`);
        return response.json();
      })
      .then((payload) => { if (!ignore) setPlayerRecords(payload); })
      .catch((error) => { if (!ignore) { setPlayerRecords(null); setRecordsError(error.message); } })
      .finally(() => { if (!ignore) setRecordsLoading(false); });
    return () => { ignore = true; };
  }, [DATA_BASE, mounted, yearStr]);

  // Weekly toggle lives in Navbar; Leaderboard reads it.
  const [showWeeks, setShowWeeks] = useState(false);

  // Live leaderboards (poll). The hook will optionally poll a weekly manifest
  // to detect changes, but the main payload is leaderboards_<year>.json.
  const { data: liveData, error: liveError, loading: liveLoading } = useR2Live(yearStr, {
    enabled: Boolean(yearStr),
    pollMs: 60_000,
    basePath: DATA_BASE,
  });

  // The leaderboards JSON is written as either:
  // 1) { "2025": { big_game: {...}, ... } }
  // 2) { big_game: {...}, ... }  (some generators strip the year wrapper)
  // Normalize so the UI always reads the per-year object.
  const rawYearBlock = useMemo(() => {
    return extractYearBlock(liveData, yearStr);
  }, [liveData, yearStr]);

  // Keep updatedAt separate so it doesn't show up as a selectable "mode".
  const lastUpdated = useMemo(() => {
    // Current payloads store updatedAt on each mode, while older payloads may
    // store it on the year block itself.
    const dt = latestUpdatedAt(rawYearBlock);
    return dt ? formatDateTime(dt) : "";
  }, [rawYearBlock]);

  const yearBlock = useMemo(() => stripUpdatedAt(rawYearBlock), [rawYearBlock]);

  useEffect(() => {
    let ignore = false;

    const loadHistoricalYearBlocks = async () => {
      const yearList = safeArray(years).map(String).filter(Boolean);
      if (!mounted || !DATA_BASE || yearList.length === 0) {
        if (!ignore) setHistoricalYearBlocks({});
        return;
      }

      const results = await Promise.all(
        yearList.map(async (year) => {
          try {
            const res = await fetch(`${DATA_BASE}/leaderboards_${year}.json`, { cache: "no-store" });
            if (!res.ok) return [year, null];
            const payload = await res.json();
            const block = stripUpdatedAt(extractYearBlock(payload, year));
            return [year, block];
          } catch {
            return [year, null];
          }
        })
      );

      if (ignore) return;

      const next = {};
      results.forEach(([year, block]) => {
        if (block && typeof block === "object") next[String(year)] = block;
      });
      setHistoricalYearBlocks(next);
    };

    loadHistoricalYearBlocks();

    return () => {
      ignore = true;
    };
  }, [DATA_BASE, mounted, years]);

  // Build a stable object for Navbar/Provider: { [year]: {modeA:..., modeB:...} }
  const lbData = useMemo(() => {
    const merged = { ...historicalYearBlocks };
    if (yearBlock) merged[yearStr] = yearBlock;
    return merged;
  }, [historicalYearBlocks, yearBlock, yearStr]);

  // Ensure current.mode stays valid as data loads/changes.
  useEffect(() => {
    const modes = Object.keys(yearBlock || {}).filter(
      (k) => !String(k).startsWith("__") && yearBlock?.[k] && typeof yearBlock[k] === "object"
    );
    if (!modes.length) return;
    if (current.mode && modes.includes(current.mode)) return;
    setCurrent((c) => ({ ...c, mode: modes[0] }));
  }, [yearBlock, current.mode]);

  const mode = current.mode;
  const leaderboardData = mode ? yearBlock?.[mode] || null : null;

  const leaderboardsUrl = `${DATA_BASE}/leaderboards_${yearStr}.json`;
  const weeklyManifestUrl = `${DATA_BASE}/weekly_manifest_${yearStr}.json`;

  const lbError = liveError;
  const lbLoading = liveLoading || (!lbError && Boolean(yearStr) && !liveData);

  // Avoid hydration mismatch for any text derived from r2Base.
  if (!mounted) {
    return (
      <div className="min-h-screen">
        <main className="mx-auto w-full max-w-6xl px-4 py-6">
          <div className="rounded-lg border border-white/10 bg-black/10 p-6 text-sm">
            Loading leaderboards…
          </div>
        </main>
      </div>
    );
  }

  return (
    <LeaderboardProvider leaderboards={lbData}>
      <div className="min-h-screen">
        <main className="mx-auto w-full max-w-6xl px-4 py-6">
          {lbError ? (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm">
              Failed to load leaderboards for {yearStr}.
              <br />
              {String(lbError)}
              <div className="mt-2 opacity-80">
                Expected JSON: <code>{leaderboardsUrl}</code>
                <div className="mt-1">
                  Expected weekly manifest: <code>{weeklyManifestUrl}</code>
                </div>
              </div>
            </div>
          ) : lbLoading || !leaderboardData ? (
            <div className="rounded-lg border border-white/10 bg-black/10 p-6 text-sm">
              Loading leaderboards…
            </div>
          ) : (
            <Leaderboard
              data={lbData}
              years={safeArray(years)}
              current={current}
              setCurrent={setCurrent}
              basePath={DATA_BASE}
              lastUpdated={lastUpdated}
              showWeeks={showWeeks}
              setShowWeeks={setShowWeeks}
              playerRecords={playerRecords}
              recordsLoading={recordsLoading}
              recordsError={recordsError}
              view={leaderboardView}
              setView={setLeaderboardView}
            />
          )}
        </main>
      </div>
    </LeaderboardProvider>
  );
}
