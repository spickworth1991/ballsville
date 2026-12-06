"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminGuard from "@/components/AdminGuard";
import AdminNav from "@/components/admin/AdminNav";

const emptyForm = () => ({ id: "", slug: "", question: "", description: "", imageKey: "", status: "draft", startsAt: "", endsAt: "", allowMultiple: false, resultsVisibility: "after_vote", options: [{ id: "", label: "" }, { id: "", label: "" }] });
const localInput = (value) => value ? new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
const apiDate = (value) => value ? new Date(value).toISOString() : null;
const avatarUrl = (id) => id ? `https://sleepercdn.com/avatars/thumbs/${encodeURIComponent(id)}` : "";

function VoteManager({ poll }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [votes, setVotes] = useState([]);
  const [removals, setRemovals] = useState([]);
  const [securityEvents, setSecurityEvents] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!open) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/admin/poll-votes?pollId=${encodeURIComponent(poll.id)}&search=${encodeURIComponent(search)}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load votes.");
      setVotes(data.votes || []); setRemovals(data.removals || []); setSecurityEvents(data.securityEvents || []);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }, [open, poll.id, search]);
  useEffect(() => { const timer = setTimeout(load, 250); return () => clearTimeout(timer); }, [load]);

  async function removeVote(vote) {
    const reason = window.prompt(`Remove ${vote.username}'s vote and allow them to vote again?\n\nOptional reason:`, "Username ownership dispute");
    if (reason === null) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/poll-votes", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ voteId: vote.id, reason }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to remove vote.");
      await load();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return <div className="mt-4 border-t border-subtle pt-4">
    <button className="text-xs font-semibold text-muted underline hover:text-primary" onClick={() => setOpen((value) => !value)}>{open ? "Hide vote management" : `Vote management (${poll.voteCount})${poll.flaggedVoteCount || poll.throttledAttemptCount ? ` · ${poll.flaggedVoteCount || 0} flagged · ${poll.throttledAttemptCount || 0} throttled` : ""}`}</button>
    {open ? <div className="mt-4 space-y-4 rounded-2xl border border-subtle bg-black/10 p-4">
      <div><label className="text-xs font-semibold uppercase tracking-wider text-muted">Find a specific vote</label><input className="input mt-2 w-full" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search username, display name, or Sleeper user ID" /></div>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      {busy ? <p className="text-sm text-muted">Loading…</p> : votes.length ? <div className="space-y-2">{votes.map((vote) => <div key={vote.id} className="flex flex-col gap-3 rounded-xl border border-subtle bg-card-surface p-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3">{vote.avatar ? <img src={avatarUrl(vote.avatar)} alt="" className="h-10 w-10 rounded-full" /> : <div className="h-10 w-10 rounded-full bg-white/10" />}<div className="min-w-0"><p className="font-semibold">{vote.username}</p><p className="truncate text-xs text-muted">{vote.displayName} · {vote.choices.map((choice) => choice.label).join(", ")} · {new Date(vote.createdAt).toLocaleString()}</p></div></div>
        <button className="btn btn-secondary ml-auto text-xs" disabled={busy} onClick={() => removeVote(vote)}>Remove vote</button>
      </div>)}</div> : <p className="text-sm text-muted">No matching votes.</p>}
      {removals.length ? <details className="text-sm"><summary className="cursor-pointer text-muted">Removed-vote history ({removals.length})</summary><div className="mt-2 space-y-2">{removals.map((row) => <div key={row.id} className="rounded-lg border border-subtle p-3"><b>{row.sleeper_username}</b><span className="text-muted"> · {row.reason || "No reason"} · {new Date(row.removed_at).toLocaleString()}</span></div>)}</div></details> : null}
      {securityEvents.length ? <details className="text-sm"><summary className="cursor-pointer text-amber-200">Suspicious network activity ({securityEvents.length})</summary><p className="mt-2 text-xs text-muted">Network references are shortened salted hashes, not raw IP addresses. A flag does not prove abuse; shared households and workplaces can trigger it.</p><div className="mt-2 space-y-2">{securityEvents.map((row, index) => <div key={`${row.createdAt}-${index}`} className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-3"><b>{row.action === "throttled" ? "Throttled attempt" : "Accepted with flag"}</b><span className="text-muted"> · {row.username || "Unknown username"} · network {row.networkRef} · {new Date(row.createdAt).toLocaleString()}</span></div>)}</div></details> : null}
    </div> : null}
  </div>;
}

function PollForm({ form, setForm, onSave, onCancel, saving }) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const updateOption = (index, label) => setForm((current) => ({ ...current, options: current.options.map((option, i) => i === index ? { ...option, label } : option) }));
  const saveLabel = saving ? "Saving…" : form.id ? "Save changes" : form.status === "published" ? "Publish poll" : form.status === "closed" ? "Save closed poll" : "Save draft";
  async function uploadArtwork(file) {
    if (!file) return;
    setUploading(true); setUploadError("");
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("section", "polls-image");
      data.append("season", String(new Date().getFullYear()));
      data.append("pollId", form.id || `draft-${crypto.randomUUID()}`);
      const response = await fetch("/api/admin/upload", { method: "POST", body: data });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || result.detail || "Image upload failed.");
      setForm((current) => ({ ...current, imageKey: result.key || "" }));
    } catch (error) { setUploadError(error.message); } finally { setUploading(false); }
  }
  return <div className="card space-y-5 border border-subtle bg-card-surface p-5 sm:p-7">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-primary">{form.id ? "Edit poll" : "New poll"}</p><h2 className="mt-1 text-2xl font-bold">{form.id ? form.question || "Untitled poll" : "Create a community poll"}</h2><p className="mt-1 text-xs text-muted">Changes are not automatic. Use the save button when you are finished.</p></div><button className="btn btn-primary shrink-0" disabled={saving} onClick={onSave}>{saveLabel}</button></div>
    <div><label className="text-sm font-semibold">Question</label><input className="input mt-2 w-full" value={form.question} onChange={(event) => setForm({ ...form, question: event.target.value })} placeholder="What should the community decide?" /></div>
    <div><label className="text-sm font-semibold">Description</label><textarea className="input mt-2 min-h-24 w-full" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Optional context or rules" /></div>
    <div className="rounded-2xl border border-subtle p-4"><div className="flex flex-col gap-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><label className="text-sm font-semibold">Poll artwork <span className="font-normal text-muted">(optional)</span></label><p className="mt-1 text-xs text-muted">Upload a JPG, PNG, WebP, GIF, or AVIF image. It appears between the poll heading and answers.</p><input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="mt-3 block w-full text-xs text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-2 file:font-semibold file:text-white" disabled={uploading} onChange={(event) => uploadArtwork(event.target.files?.[0])} />{uploadError ? <p className="mt-2 text-xs text-red-300">{uploadError}</p> : null}{uploading ? <p className="mt-2 text-xs text-primary">Uploading artwork…</p> : null}</div>{form.imageKey ? <div className="relative shrink-0"><img src={`/r2/${form.imageKey}?v=${encodeURIComponent(form.imageKey)}`} alt="Poll artwork preview" className="h-28 w-44 rounded-xl border border-subtle bg-black/20 object-contain" /><button type="button" className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-red-500 text-sm font-bold text-white shadow" aria-label="Remove poll artwork" onClick={() => setForm({ ...form, imageKey: "" })}>×</button></div> : null}</div></div>
    <div><label className="text-sm font-semibold">URL slug</label><input className="input mt-2 w-full" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} placeholder="Created from the question if left blank" /></div>
    <div><div className="flex items-center justify-between"><label className="text-sm font-semibold">Answer choices</label><button className="text-xs text-primary underline" onClick={() => setForm({ ...form, options: [...form.options, { id: "", label: "" }] })}>Add choice</button></div><div className="mt-2 space-y-2">{form.options.map((option, index) => <div key={option.id || index} className="flex gap-2"><input className="input flex-1" value={option.label} onChange={(event) => updateOption(index, event.target.value)} placeholder={`Choice ${index + 1}`} /><button className="btn btn-secondary px-3" disabled={form.options.length <= 2} onClick={() => setForm({ ...form, options: form.options.filter((_, i) => i !== index) })}>×</button></div>)}</div></div>
    <div className="grid gap-4 sm:grid-cols-2"><div><label className="text-sm font-semibold">Opens</label><input type="datetime-local" className="input mt-2 w-full" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} /></div><div><label className="text-sm font-semibold">Deadline</label><input type="datetime-local" className="input mt-2 w-full" value={form.endsAt} onChange={(event) => setForm({ ...form, endsAt: event.target.value })} /></div></div>
    <div className="grid gap-4 sm:grid-cols-2"><div><label className="text-sm font-semibold">Publishing status</label><select className="input mt-2 w-full" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="draft">Draft</option><option value="published">Published</option><option value="closed">Manually closed</option></select></div><div><label className="text-sm font-semibold">Show results</label><select className="input mt-2 w-full" value={form.resultsVisibility} onChange={(event) => setForm({ ...form, resultsVisibility: event.target.value })}><option value="always">Always</option><option value="after_vote">After someone votes</option><option value="after_close">After the deadline</option></select></div></div>
    <label className="flex items-center gap-3 rounded-xl border border-subtle p-4"><input type="checkbox" checked={form.allowMultiple} onChange={(event) => setForm({ ...form, allowMultiple: event.target.checked })} /><span><b>Allow multiple answers</b><span className="block text-xs text-muted">Otherwise voters must choose exactly one.</span></span></label>
    <div className="sticky bottom-3 flex flex-wrap items-center gap-3 rounded-2xl border border-primary/30 bg-card-surface/95 p-3 shadow-xl backdrop-blur"><button className="btn btn-primary" disabled={saving} onClick={onSave}>{saveLabel}</button><span className="text-xs text-muted">Nothing is saved until this button succeeds.</span>{form.id ? <button className="btn btn-secondary ml-auto" onClick={onCancel}>Cancel editing</button> : null}</div>
  </div>;
}

function AdminPollsInner() {
  const [polls, setPolls] = useState([]), [form, setForm] = useState(emptyForm), [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [message, setMessage] = useState(""), [success, setSuccess] = useState("");
  const load = useCallback(async () => { setLoading(true); try { const response = await fetch("/api/admin/polls", { cache: "no-store" }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || "Unable to load polls."); setPolls(data.polls || []); } catch (err) { setMessage(err.message); } finally { setLoading(false); } }, []);
  useEffect(() => { load(); }, [load]);
  const prepared = useMemo(() => ({ ...form, startsAt: apiDate(form.startsAt), endsAt: apiDate(form.endsAt) }), [form]);
  async function save() { setSaving(true); setMessage(""); setSuccess(""); const savedQuestion = form.question; const savedStatus = form.status; try { const response = await fetch("/api/admin/polls", { method: form.id ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(prepared) }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || "Unable to save poll."); setForm(emptyForm()); setSuccess(`Saved “${savedQuestion}” as ${savedStatus} at ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. It now appears in Existing polls below.`); await load(); } catch (err) { setMessage(err.message); } finally { setSaving(false); } }
  function edit(poll) { setMessage(""); setSuccess(""); setForm({ id: poll.id, slug: poll.slug, question: poll.question, description: poll.description, imageKey: poll.imageKey || "", status: poll.status, startsAt: localInput(poll.startsAt), endsAt: localInput(poll.endsAt), allowMultiple: poll.allowMultiple, resultsVisibility: poll.resultsVisibility, options: poll.options }); window.scrollTo({ top: 0, behavior: "smooth" }); }
  async function remove(poll) { if (!window.confirm(`Delete “${poll.question}” and all of its votes? This cannot be undone.`)) return; const response = await fetch(`/api/admin/polls?id=${encodeURIComponent(poll.id)}`, { method: "DELETE" }); const data = await response.json().catch(() => ({})); if (!response.ok) return setMessage(data.error || "Unable to delete poll."); await load(); }
  return <section className="section"><div className="container-site max-w-5xl space-y-7"><AdminNav eyebrow="Admin" title="Community Polls" description="Create unique polls, schedule deadlines, control results, and resolve individual vote disputes." />
    <PollForm form={form} setForm={setForm} onSave={save} onCancel={() => setForm(emptyForm())} saving={saving} />
    {success ? <p role="status" className="rounded-xl border border-emerald-400/35 bg-emerald-400/10 p-4 text-sm font-semibold text-emerald-200">✓ {success}</p> : null}
    {message ? <p role="alert" className="rounded-xl border border-red-400/35 bg-red-400/10 p-4 text-sm text-red-200">{message}</p> : null}
    <div><h2 className="text-xl font-bold">Existing polls</h2><div className="mt-3 space-y-3">{loading ? <p className="text-muted">Loading…</p> : polls.length ? polls.map((poll) => <article key={poll.id} className="card border border-subtle bg-card-surface p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-start"><div className="min-w-0 flex-1"><div className="flex flex-wrap gap-2"><span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-bold uppercase text-primary">{poll.state}</span><span className="rounded-full bg-white/10 px-2 py-1 text-[10px] text-muted">{poll.voteCount} votes</span></div><h3 className="mt-2 text-lg font-bold">{poll.question}</h3><p className="mt-1 text-xs text-muted">/polls · {poll.slug}{poll.endsAt ? ` · closes ${new Date(poll.endsAt).toLocaleString()}` : ""}</p></div><div className="flex gap-2"><button className="btn btn-secondary text-xs" onClick={() => edit(poll)}>Edit</button><button className="btn btn-secondary text-xs" onClick={() => remove(poll)}>Delete</button></div></div><VoteManager poll={poll} /></article>) : <p className="card p-6 text-muted">No polls created yet.</p>}</div></div>
  </div></section>;
}

export default function AdminPollsPage() { return <AdminGuard><AdminPollsInner /></AdminGuard>; }
