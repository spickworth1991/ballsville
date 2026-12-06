import { cleanText, pollDb, pollJson, uuid } from "../../_lib/polls.js";
import { readAdminSession } from "../../_lib/adminAuth.js";

export async function onRequestGet({ request, env }) {
  try {
    const db = pollDb(env);
    if (!db) return pollJson({ error: "POLLS_DB is not configured." }, 503);
    const url = new URL(request.url);
    const pollId = cleanText(url.searchParams.get("pollId"), 100);
    const search = cleanText(url.searchParams.get("search"), 80);
    if (!pollId) return pollJson({ error: "Choose a poll." }, 400);
    const pattern = `%${search}%`;
    const votes = search
      ? await db.prepare("SELECT * FROM poll_votes WHERE poll_id = ? AND (sleeper_username LIKE ? OR sleeper_display_name LIKE ? OR sleeper_user_id = ?) ORDER BY created_at DESC LIMIT 100").bind(pollId, pattern, pattern, search).all()
      : await db.prepare("SELECT * FROM poll_votes WHERE poll_id = ? ORDER BY created_at DESC LIMIT 100").bind(pollId).all();
    const rows = [];
    for (const vote of votes.results || []) {
      const choices = await db.prepare("SELECT o.id, o.label FROM poll_vote_choices vc JOIN poll_options o ON o.id = vc.option_id WHERE vc.vote_id = ? ORDER BY o.position").bind(vote.id).all();
      rows.push({
        id: vote.id, pollId: vote.poll_id, sleeperUserId: vote.sleeper_user_id, username: vote.sleeper_username,
        displayName: vote.sleeper_display_name, avatar: vote.sleeper_avatar, createdAt: vote.created_at, choices: choices.results || [],
        riskLevel: Number(vote.risk_level || 0), riskFlags: JSON.parse(vote.risk_flags_json || "[]"), networkRef: vote.ip_hash ? String(vote.ip_hash).slice(0, 10) : "",
      });
    }
    const removals = await db.prepare("SELECT * FROM poll_vote_removals WHERE poll_id = ? ORDER BY removed_at DESC LIMIT 50").bind(pollId).all();
    const security = await db.prepare("SELECT sleeper_username, ip_hash, action, detail, created_at FROM poll_security_events WHERE poll_id = ? AND action IN ('flagged', 'throttled') ORDER BY created_at DESC LIMIT 50").bind(pollId).all();
    return pollJson({ votes: rows, removals: removals.results || [], securityEvents: (security.results || []).map((event) => ({ username: event.sleeper_username, networkRef: String(event.ip_hash || "").slice(0, 10), action: event.action, detail: event.detail, createdAt: event.created_at })) });
  } catch (error) {
    return pollJson({ error: error?.message || "Unable to load votes." }, 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const db = pollDb(env);
    if (!db) return pollJson({ error: "POLLS_DB is not configured." }, 503);
    const body = await request.json().catch(() => ({}));
    const voteId = cleanText(body.voteId, 100);
    const reason = cleanText(body.reason, 500);
    const vote = await db.prepare("SELECT * FROM poll_votes WHERE id = ?").bind(voteId).first();
    if (!vote) return pollJson({ error: "Vote not found." }, 404);
    const choices = await db.prepare("SELECT o.id, o.label FROM poll_vote_choices vc JOIN poll_options o ON o.id = vc.option_id WHERE vc.vote_id = ?").bind(voteId).all();
    const admin = await readAdminSession(request, env);
    await db.batch([
      db.prepare("INSERT INTO poll_vote_removals (id, poll_id, vote_id, sleeper_user_id, sleeper_username, choices_json, reason, removed_by, removed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(uuid(), vote.poll_id, vote.id, vote.sleeper_user_id, vote.sleeper_username, JSON.stringify(choices.results || []), reason, admin?.username || "admin", new Date().toISOString()),
      db.prepare("DELETE FROM poll_votes WHERE id = ?").bind(voteId),
    ]);
    return pollJson({ ok: true });
  } catch (error) {
    return pollJson({ error: error?.message || "Unable to remove vote." }, 500);
  }
}
