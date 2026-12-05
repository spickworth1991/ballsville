"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

function avatarUrl(id) {
  return id ? `https://sleepercdn.com/avatars/thumbs/${encodeURIComponent(id)}` : "";
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(date);
}

function Turnstile({ onToken }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    const render = () => {
      if (!ref.current || !window.turnstile || ref.current.dataset.rendered) return;
      ref.current.dataset.rendered = "1";
      window.turnstile.render(ref.current, { sitekey: TURNSTILE_SITE_KEY, theme: "dark", callback: onToken, "expired-callback": () => onToken("") });
    };
    const existing = document.querySelector('script[data-ballsville-turnstile="1"]');
    if (existing) { render(); existing.addEventListener("load", render); return () => existing.removeEventListener("load", render); }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.dataset.ballsvilleTurnstile = "1";
    script.addEventListener("load", render);
    document.head.appendChild(script);
    return () => script.removeEventListener("load", render);
  }, [onToken]);
  return TURNSTILE_SITE_KEY ? <div ref={ref} className="min-h-[65px]" /> : null;
}

function PollCard({ poll, onRefresh }) {
  const [username, setUsername] = useState("");
  const [user, setUser] = useState(null);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const onTurnstile = useCallback((token) => setTurnstileToken(token), []);
  const showResults = poll.totalVotes !== null;
  const maxVotes = Math.max(1, ...(poll.options || []).map((option) => Number(option.votes || 0)));

  async function lookup() {
    setBusy(true); setMessage(""); setUser(null);
    try {
      const response = await fetch(`/api/polls/sleeper?username=${encodeURIComponent(username.trim())}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Sleeper account not found.");
      setUser(data.user);
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }

  function choose(id) {
    setSelected((current) => poll.allowMultiple ? (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]) : [id]);
  }

  async function vote() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/polls/vote", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ pollId: poll.id, optionIds: selected, sleeperUsername: user.username, sleeperUserId: user.userId, turnstileToken }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Vote failed.");
      setMessage("Your vote has been counted. Thank you!");
      await onRefresh();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }

  return (
    <article className="overflow-hidden rounded-3xl border border-subtle bg-card-surface shadow-xl">
      <div className="border-b border-subtle bg-[radial-gradient(circle_at_top_right,rgba(122,212,242,.14),transparent_48%)] p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-primary">
          Community Poll
          <span className={`rounded-full px-2.5 py-1 text-[10px] tracking-normal ${poll.state === "open" ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10 text-muted"}`}>{poll.state}</span>
        </div>
        <h2 className="mt-3 text-2xl font-bold text-foreground">{poll.question}</h2>
        {poll.description ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">{poll.description}</p> : null}
        {poll.endsAt ? <p className="mt-3 text-xs text-muted">{poll.state === "closed" ? "Closed" : "Voting closes"} {formatDate(poll.endsAt)}</p> : null}
      </div>

      {poll.imageKey ? <img src={`/r2/${poll.imageKey}`} alt="" className="max-h-[420px] w-full border-b border-subtle bg-black/20 object-contain" loading="lazy" /> : null}

      <div className="space-y-5 p-5 sm:p-7">
        {showResults ? (
          <div className="space-y-3">
            {poll.options.map((option) => {
              const votes = Number(option.votes || 0);
              const percent = poll.totalVotes ? Math.round((votes / poll.totalVotes) * 100) : 0;
              return <div key={option.id} className={`rounded-2xl border p-4 ${poll.ownChoiceIds?.includes(option.id) ? "border-primary/60 bg-primary/10" : "border-subtle bg-black/10"}`}>
                <div className="flex justify-between gap-4 text-sm"><span className="font-semibold">{option.label}</span><span className="text-muted">{votes} · {percent}%</span></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(votes / maxVotes) * 100}%` }} /></div>
              </div>;
            })}
            <p className="text-xs text-muted">{poll.totalVotes} total selection{poll.totalVotes === 1 ? "" : "s"}{poll.hasVoted && poll.voter ? ` · Voted as ${poll.voter.username}` : ""}</p>
          </div>
        ) : null}
        {poll.state === "open" && !poll.hasVoted ? (
          <>
            {!user ? (
              <div>
                <label className="text-sm font-semibold" htmlFor={`username-${poll.id}`}>Sleeper username</label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input id={`username-${poll.id}`} className="input flex-1" value={username} onChange={(event) => setUsername(event.target.value)} onKeyDown={(event) => event.key === "Enter" && lookup()} placeholder="Enter your Sleeper username" />
                  <button className="btn btn-primary" disabled={busy || !username.trim()} onClick={lookup}>{busy ? "Looking…" : "Find my account"}</button>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-primary/35 bg-primary/10 p-4">
                  <p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Is this you?</p>
                  <div className="mt-3 flex items-center gap-3">
                    {user.avatar ? <img src={avatarUrl(user.avatar)} alt="" className="h-14 w-14 rounded-full border border-white/20 object-cover" /> : <div className="h-14 w-14 rounded-full bg-white/10" />}
                    <div className="min-w-0"><p className="font-bold text-foreground">Voting as {user.username}</p><p className="truncate text-sm text-muted">{user.displayName}</p></div>
                    <button className="ml-auto text-xs text-muted underline" onClick={() => { setUser(null); setSelected([]); }}>Not me</button>
                  </div>
                </div>
                <fieldset className="space-y-2">
                  <legend className="mb-2 text-sm font-semibold">Choose {poll.allowMultiple ? "one or more answers" : "one answer"}</legend>
                  {poll.options.map((option) => <label key={option.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition ${selected.includes(option.id) ? "border-primary bg-primary/10" : "border-subtle hover:border-accent"}`}>
                    <input type={poll.allowMultiple ? "checkbox" : "radio"} name={`poll-${poll.id}`} checked={selected.includes(option.id)} onChange={() => choose(option.id)} />
                    <span className="font-medium">{option.label}</span>
                  </label>)}
                </fieldset>
                <Turnstile onToken={onTurnstile} />
                <button className="btn btn-primary w-full sm:w-auto" disabled={busy || !selected.length || (Boolean(TURNSTILE_SITE_KEY) && !turnstileToken)} onClick={vote}>{busy ? "Submitting…" : "Submit vote"}</button>
                <p className="text-xs leading-5 text-muted">
                  When you submit, we create a necessary device cookie to prevent duplicate voting. It is not used for advertising or cross-site tracking. <a href="/privacy" className="text-primary underline">Privacy & Cookies</a>
                </p>
              </>
            )}
          </>
        ) : !showResults ? (
          <p className="rounded-2xl border border-subtle bg-black/10 p-4 text-sm text-muted">{poll.hasVoted ? "Your vote has been recorded. Results will be shown when this poll closes." : poll.state === "scheduled" ? `Voting opens ${formatDate(poll.startsAt)}.` : "Voting is closed."}</p>
        ) : null}
        {message ? <p className={`text-sm ${message.startsWith("Your vote") ? "text-emerald-300" : "text-amber-300"}`}>{message}</p> : null}
      </div>
    </article>
  );
}

export default function PollsClient() {
  const [polls, setPolls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/polls", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load polls.");
      setPolls(data.polls || []); setError("");
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const ordered = useMemo(() => {
    const rank = { open: 0, scheduled: 1, closed: 2 };
    return [...polls].sort((a, b) => (rank[a.state] ?? 9) - (rank[b.state] ?? 9));
  }, [polls]);
  return <section className="section"><div className="container-site max-w-4xl space-y-7">
    <header className="text-center"><p className="text-xs font-bold uppercase tracking-[.22em] text-primary">Ballsville Community</p><h1 className="mt-2 text-4xl font-black text-foreground sm:text-5xl">Polls</h1><p className="mx-auto mt-3 max-w-2xl text-muted">Make your voice heard. Verify your Sleeper account, confirm it’s you, and vote once in each poll.</p></header>
    {loading ? <div className="card p-6 text-muted">Loading polls…</div> : error ? <div className="card border-red-500/40 p-6 text-red-300">{error}</div> : ordered.length ? ordered.map((poll) => <PollCard key={poll.id} poll={poll} onRefresh={load} />) : <div className="card p-8 text-center text-muted">There are no community polls yet.</div>}
  </div></section>;
}
