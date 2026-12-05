import { deviceIdentity, pollDb, pollJson, pollState, publicPoll } from "../../_lib/polls.js";

async function optionsFor(db, pollId) {
  const result = await db.prepare("SELECT id, label, position FROM poll_options WHERE poll_id = ? ORDER BY position, id").bind(pollId).all();
  return result.results || [];
}

async function ownVoteFor(db, pollId, deviceHash) {
  if (!deviceHash) return null;
  const vote = await db.prepare("SELECT id, sleeper_username, sleeper_display_name, sleeper_avatar FROM poll_votes WHERE poll_id = ? AND device_hash = ?").bind(pollId, deviceHash).first();
  if (!vote) return null;
  const choices = await db.prepare("SELECT option_id FROM poll_vote_choices WHERE vote_id = ?").bind(vote.id).all();
  return {
    choiceIds: (choices.results || []).map((row) => row.option_id),
    voter: { username: vote.sleeper_username, displayName: vote.sleeper_display_name, avatar: vote.sleeper_avatar },
  };
}

async function resultsFor(db, pollId) {
  const result = await db.prepare("SELECT option_id, COUNT(*) AS votes FROM poll_vote_choices WHERE option_id IN (SELECT id FROM poll_options WHERE poll_id = ?) GROUP BY option_id").bind(pollId).all();
  return new Map((result.results || []).map((row) => [row.option_id, Number(row.votes || 0)]));
}

function mayShowResults(poll, ownVote) {
  if (poll.results_visibility === "always") return true;
  if (poll.results_visibility === "after_vote") return Boolean(ownVote) || pollState(poll) === "closed";
  return pollState(poll) === "closed";
}

export async function onRequestGet({ request, env }) {
  try {
    const db = pollDb(env);
    if (!db) return pollJson({ error: "Poll storage is not configured." }, 503);
    const url = new URL(request.url);
    const slug = String(url.searchParams.get("slug") || "").trim();
    const device = await deviceIdentity(request, env);
    const headers = {};

    if (slug) {
      const poll = await db.prepare("SELECT * FROM polls WHERE slug = ? AND status != 'draft'").bind(slug).first();
      if (!poll) return pollJson({ error: "Poll not found." }, 404, headers);
      const [options, ownVote] = await Promise.all([optionsFor(db, poll.id), ownVoteFor(db, poll.id, device.hash)]);
      const results = mayShowResults(poll, ownVote) ? await resultsFor(db, poll.id) : null;
      return pollJson({ poll: publicPoll(poll, options, { results, ownVote }) }, 200, headers);
    }

    const query = await db.prepare("SELECT * FROM polls WHERE status != 'draft' ORDER BY CASE WHEN status = 'published' THEN 0 ELSE 1 END, COALESCE(ends_at, '9999'), created_at DESC").all();
    const polls = [];
    for (const poll of query.results || []) {
      const [options, ownVote] = await Promise.all([optionsFor(db, poll.id), ownVoteFor(db, poll.id, device.hash)]);
      const results = mayShowResults(poll, ownVote) ? await resultsFor(db, poll.id) : null;
      polls.push(publicPoll(poll, options, { results, ownVote }));
    }
    return pollJson({ polls }, 200, headers);
  } catch (error) {
    return pollJson({ error: error?.message || "Unable to load polls." }, 500);
  }
}
