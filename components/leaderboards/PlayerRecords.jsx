"use client";

import { useMemo, useState } from "react";

const pct = (value) => value == null ? "—" : `${(Number(value) * 100).toFixed(1)}%`;
const points = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const record = (row) => `${row?.wins || 0}-${row?.losses || 0}${row?.ties ? `-${row.ties}` : ""}`;
const sum = (rows, field) => rows.reduce((total, row) => total + Number(row?.[field] || 0), 0);

function InfoTip({ text, label = "More information", align = "center" }) {
  const position = align === "right" ? "right-0" : align === "left" ? "left-0" : "left-1/2 -translate-x-1/2";
  return <span className="group/tip relative ml-1 inline-flex align-middle"><button type="button" aria-label={label} className="grid h-4 w-4 place-items-center rounded-full border border-current/35 text-[9px] font-black opacity-65 transition hover:opacity-100 focus:opacity-100">?</button><span role="tooltip" className={`pointer-events-none absolute bottom-[calc(100%+.45rem)] z-50 hidden w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-white/15 bg-[#090d14] p-3 text-left text-[11px] font-medium normal-case leading-5 tracking-normal text-slate-200 shadow-2xl group-hover/tip:block group-focus-within/tip:block ${position}`}>{text}</span></span>;
}

function selectPlayerModes(player, selectedModes) {
  const modes = (player?.modes || []).filter((mode) => selectedModes.has(mode.key));
  const wins = sum(modes, "wins"), losses = sum(modes, "losses"), ties = sum(modes, "ties");
  const games = wins + losses + ties;
  return {
    ...player,
    modes,
    teams: sum(modes, "teams"),
    leagues: sum(modes, "teams"),
    wins, losses, ties, games,
    h2hWins: sum(modes, "h2hWins"), h2hLosses: sum(modes, "h2hLosses"), h2hTies: sum(modes, "h2hTies"),
    medianWins: sum(modes, "medianWins"), medianLosses: sum(modes, "medianLosses"), medianTies: sum(modes, "medianTies"),
    pointsFor: sum(modes, "pointsFor"),
    eliminationAdjustedTeams: sum(modes, "eliminationAdjustedTeams"),
    winPercentage: games ? (wins + ties * 0.5) / games : null,
  };
}

function PlayerAvatar({ player, className = "h-12 w-12", textClass = "text-base" }) {
  return player?.avatar ? (
    <img src={`https://sleepercdn.com/avatars/thumbs/${encodeURIComponent(player.avatar)}`} alt="" className={`${className} rounded-full border border-white/20 bg-black/30 object-cover shadow-lg`} />
  ) : (
    <span className={`${className} ${textClass} grid place-items-center rounded-full border border-white/20 bg-black/30 font-black text-white shadow-lg`}>
      {String(player?.ownerName || "?").charAt(0).toUpperCase()}
    </span>
  );
}

const podiumStyle = {
  1: { order: "md:order-2", height: "md:min-h-[285px]", border: "border-amber-300/55", glow: "shadow-[0_22px_70px_rgba(251,191,36,.18)]", bg: "from-amber-300/24 via-amber-400/10", medal: "🥇", label: "Champion", avatar: "h-24 w-24", text: "text-3xl" },
  2: { order: "md:order-1", height: "md:min-h-[245px]", border: "border-slate-200/35", glow: "shadow-[0_18px_55px_rgba(226,232,240,.10)]", bg: "from-slate-200/16 via-slate-300/5", medal: "🥈", label: "Second place", avatar: "h-20 w-20", text: "text-2xl" },
  3: { order: "md:order-3", height: "md:min-h-[225px]", border: "border-orange-400/35", glow: "shadow-[0_18px_55px_rgba(251,146,60,.09)]", bg: "from-orange-400/15 via-orange-500/5", medal: "🥉", label: "Third place", avatar: "h-20 w-20", text: "text-2xl" },
};

function PodiumCard({ player, place }) {
  if (!player) return null;
  const style = podiumStyle[place];
  return (
    <article className={`${style.order} ${style.height} ${style.border} ${style.glow} relative overflow-visible rounded-[1.75rem] border bg-gradient-to-b ${style.bg} to-card-surface p-5 text-center hover:z-30 focus-within:z-30`}>
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent" />
      <div className="text-4xl" aria-hidden="true">{style.medal}</div>
      <div className="mt-1 text-[10px] font-black uppercase tracking-[.24em] text-white/45">{style.label}</div>
      <div className="mx-auto mt-4 w-fit"><PlayerAvatar player={player} className={style.avatar} textClass={style.text} /></div>
      <h3 className="mt-3 truncate text-lg font-black text-white" title={player.ownerName}>{player.ownerName}</h3>
      {player.username && player.username.toLowerCase() !== player.ownerName.toLowerCase() ? <p className="truncate text-xs text-white/40">@{player.username}</p> : null}
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-black/20 p-3">
        <div><strong className="block text-lg text-white">{record(player)}</strong><span className="text-[8px] font-black uppercase tracking-wider text-white/35">Record <InfoTip label="About record" text="Combined wins, losses, and ties across the selected game types. It includes head-to-head and league-median results when a league uses median scoring." /></span></div>
        <div><strong className="block text-lg text-white">{pct(player.winPercentage)}</strong><span className="text-[8px] font-black uppercase tracking-wider text-white/35">Win rate <InfoTip label="About win rate" text="Wins plus half credit for ties, divided by all counted decisions." /></span></div>
        <div><strong className="block text-lg text-white">{player.teams}</strong><span className="text-[8px] font-black uppercase tracking-wider text-white/35">Teams</span></div>
      </div>
    </article>
  );
}

function RecordRow({ player, rank }) {
  return (
    <details className="group border-t border-subtle first:border-t-0">
      <summary className="grid cursor-pointer list-none grid-cols-[42px_minmax(0,1fr)_72px_68px] items-center gap-2 px-3 py-3 transition hover:bg-white/[.035] sm:grid-cols-[48px_minmax(210px,1.4fr)_90px_90px_90px_90px] sm:px-5">
        <span className={`text-center text-sm font-black ${rank <= 3 ? "text-amber-300" : "text-muted"}`}>#{rank}</span>
        <span className="flex min-w-0 items-center gap-3"><PlayerAvatar player={player} className="h-10 w-10" textClass="text-sm" /><span className="min-w-0"><strong className="block truncate text-sm text-foreground">{player.ownerName}</strong><span className="block truncate text-[10px] text-muted">{player.teams} team{player.teams === 1 ? "" : "s"} · {player.modes.length} mode{player.modes.length === 1 ? "" : "s"}</span></span></span>
        <strong className="text-center text-sm text-foreground">{record(player)}</strong>
        <span className="text-right text-xs font-bold text-accent sm:text-center">{pct(player.winPercentage)}</span>
        <span className="hidden text-center text-xs text-muted sm:block">{points(player.pointsFor)}</span>
        <span className="hidden text-center text-xs text-muted sm:block">{player.h2hWins}-{player.h2hLosses}{player.h2hTies ? `-${player.h2hTies}` : ""}</span>
      </summary>
      <div className="border-t border-subtle bg-black/10 px-4 py-4 sm:px-16">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {player.modes.map((mode) => <div key={mode.key} className="rounded-xl border border-subtle bg-panel/35 p-3"><div className="text-[9px] font-black uppercase tracking-[.18em] text-accent">{mode.name}</div><div className="mt-1 flex items-end justify-between gap-3"><strong className="text-base text-foreground">{record(mode)}</strong><span className="text-xs text-muted">{mode.teams} team{mode.teams === 1 ? "" : "s"} · {points(mode.pointsFor)} pts</span></div></div>)}
        </div>
        <p className="mt-3 text-[10px] text-muted">Record split: {player.h2hWins}-{player.h2hLosses}{player.h2hTies ? `-${player.h2hTies}` : ""} head-to-head · {player.medianWins}-{player.medianLosses}{player.medianTies ? `-${player.medianTies}` : ""} against league median</p>
      </div>
    </details>
  );
}

export default function PlayerRecords({ document, loading, error, year, years, onYearChange, lastUpdated }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("standings");
  const [minimumLeagues, setMinimumLeagues] = useState(0);
  const [excludedModes, setExcludedModes] = useState(() => new Set());
  const records = Array.isArray(document?.records) ? document.records : [];
  const modeOptions = Array.isArray(document?.modes) ? document.modes : [];
  const selectedModes = useMemo(() => new Set(modeOptions.filter((mode) => !excludedModes.has(mode.key)).map((mode) => mode.key)), [modeOptions, excludedModes]);
  const rankedRecords = useMemo(() => records.map((row) => selectPlayerModes(row, selectedModes)).filter((row) => row.teams > 0 && row.leagues >= minimumLeagues).sort((a, b) => b.wins - a.wins || (b.winPercentage ?? -1) - (a.winPercentage ?? -1) || b.pointsFor - a.pointsFor || a.ownerName.localeCompare(b.ownerName)), [records, selectedModes, minimumLeagues]);
  const rankByKey = useMemo(() => new Map(rankedRecords.map((row, index) => [row.ownerId || row.username || row.ownerName, index + 1])), [rankedRecords]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = needle ? rankedRecords.filter((row) => `${row.ownerName} ${row.username}`.toLowerCase().includes(needle)) : [...rankedRecords];
    if (sort === "winRate") rows.sort((a, b) => (b.winPercentage ?? -1) - (a.winPercentage ?? -1) || b.wins - a.wins);
    if (sort === "points") rows.sort((a, b) => b.pointsFor - a.pointsFor || b.wins - a.wins);
    if (sort === "name") rows.sort((a, b) => a.ownerName.localeCompare(b.ownerName));
    return rows;
  }, [rankedRecords, query, sort]);

  const toggleMode = (key) => setExcludedModes((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  return (
    <section className="overflow-hidden rounded-[2rem] border border-subtle bg-card-surface shadow-2xl">
      <header className="border-b border-subtle bg-[radial-gradient(circle_at_top,rgba(122,212,242,.15),transparent_58%)] p-5 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.28em] text-accent">Ballsville career board</p><h2 className="mt-2 text-3xl font-black text-foreground sm:text-4xl">Player Records</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Official records combined across every Ballsville team for the selected season. Median-game results are included in leagues that use them.</p>{lastUpdated ? <p className="mt-2 text-[10px] text-muted">Last updated {lastUpdated}</p> : null}</div><label className="rounded-2xl border border-subtle bg-panel/50 px-4 py-2"><span className="block text-[9px] font-black uppercase tracking-wider text-muted">Season</span><select value={year} onChange={(event) => onYearChange(event.target.value)} className="mt-1 bg-transparent text-sm font-black text-foreground outline-none">{years.map((item) => <option key={item} value={item} className="bg-card-surface">{item}</option>)}</select></label></div>
      </header>

      {loading ? <div className="p-12 text-center text-sm text-muted">Loading saved player records…</div> : error ? <div className="m-5 rounded-2xl border border-red-400/30 bg-red-500/10 p-5 text-sm text-red-200">{error}</div> : records.length ? <>
        <div className="border-b border-subtle px-5 py-4 sm:px-8"><div className="flex flex-wrap items-center justify-between gap-3"><div><div className="text-[9px] font-black uppercase tracking-[.2em] text-muted">Game types included</div><p className="mt-1 text-xs text-muted">The podium and every total update immediately.</p></div><button type="button" onClick={() => setExcludedModes(new Set())} className="text-xs font-bold text-accent hover:underline">Select all</button></div><div className="mt-3 flex flex-wrap gap-2">{modeOptions.map((mode) => { const active = selectedModes.has(mode.key); return <button type="button" key={mode.key} onClick={() => toggleMode(mode.key)} className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${active ? "border-accent/45 bg-accent/15 text-accent" : "border-subtle bg-black/15 text-muted opacity-55"}`}><span className="mr-1.5">{active ? "✓" : "+"}</span>{mode.name}</button>; })}</div></div>
        {rankedRecords.length ? <div className="grid items-end gap-4 p-5 md:grid-cols-3 md:p-8"><PodiumCard player={rankedRecords[0]} place={1} /><PodiumCard player={rankedRecords[1]} place={2} /><PodiumCard player={rankedRecords[2]} place={3} /></div> : <div className="p-10 text-center text-sm text-muted">Select at least one game type to build the records board.</div>}
        <div className="border-t border-subtle p-4 sm:p-6"><div className="grid gap-3 sm:grid-cols-[minmax(180px,1fr)_auto_auto] sm:items-end"><input value={query} onChange={(event) => setQuery(event.target.value)} className="input w-full" placeholder="Search Sleeper name or username" /><label><span className="mb-1 flex text-[9px] font-black uppercase tracking-wider text-muted">Minimum leagues <InfoTip label="About minimum leagues" text="Hide smaller samples when comparing win percentage. The count uses only the game types currently selected. The default is all players." /></span><select value={minimumLeagues} onChange={(event) => setMinimumLeagues(Number(event.target.value))} className="input w-full sm:w-40"><option value={0}>All players</option><option value={2}>2+ leagues</option><option value={3}>3+ leagues</option><option value={5}>5+ leagues</option><option value={10}>10+ leagues</option><option value={25}>25+ leagues</option><option value={50}>50+ leagues</option></select></label><label><span className="mb-1 block text-[9px] font-black uppercase tracking-wider text-muted">Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value)} className="input w-full sm:w-44"><option value="standings">Total wins</option><option value="winRate">Win percentage</option><option value="points">Total points</option><option value="name">Player name</option></select></label></div><div className="mt-4 rounded-2xl border border-subtle"><div className="grid grid-cols-[42px_minmax(0,1fr)_72px_68px] gap-2 rounded-t-2xl bg-panel/70 px-3 py-2 text-[8px] font-black uppercase tracking-wider text-muted sm:grid-cols-[48px_minmax(210px,1.4fr)_90px_90px_90px_90px] sm:px-5"><span className="text-center">Rank <InfoTip align="left" label="About overall rank" text="The podium and rank prioritize total wins. Win percentage, then total points, break ties." /></span><span>Player</span><span className="text-center">Record <InfoTip label="About record" text="Combined W-L-T across the selected game types. Head-to-head and median decisions are both included when applicable." /></span><span className="text-right sm:text-center">Win % <InfoTip label="About win percentage" text="Wins plus half credit for ties, divided by all counted decisions." /></span><span className="hidden text-center sm:block">Points <InfoTip label="About points" text="Total fantasy points scored by all of this player's teams in the selected game types." /></span><span className="hidden text-center sm:block">H2H <InfoTip align="right" label="About head-to-head record" text="Only results against the scheduled weekly opponent. Record can be higher because it also includes league-median results in leagues that use them." /></span></div>{visible.map((player) => <RecordRow key={player.ownerId || player.username || player.ownerName} player={player} rank={rankByKey.get(player.ownerId || player.username || player.ownerName)} />)}{!visible.length ? <div className="p-8 text-center text-sm text-muted">No players match the selected game types, minimum leagues, and search.</div> : null}</div><p className="mt-3 text-[10px] leading-5 text-muted"><strong className="text-foreground">Ranking:</strong> Most total wins ranks first; win percentage and then total points break ties. <strong className="text-foreground">Record vs. H2H:</strong> Record is the full combined W-L-T total. H2H shows only weekly opponent matchups; median results are shown separately when you expand a player.</p>{rankedRecords.some((row) => row.eliminationAdjustedTeams > 0) ? <p className="mt-2 text-[10px] leading-5 text-muted">Highlander and Gauntlet records stop after each team’s final active scoring week. Post-elimination losses and ties are not counted.</p> : null}</div>
      </> : <div className="p-12 text-center text-sm text-muted">No saved player records are available for {year} yet.</div>}
    </section>
  );
}
