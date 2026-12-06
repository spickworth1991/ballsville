import { cleanText, deviceIdentity, pollDb, pollJson, pollNetworkIdentity, pollState, sleeperUser, uuid, verifyTurnstile } from "../../_lib/polls.js";

const NETWORK_WINDOW_MS = 60 * 60 * 1000;
const FLAG_AFTER_ACCEPTED = 3;
const THROTTLE_AFTER_ACCEPTED = 5;

export function networkVoteDecision({ accepted = 0, oldest = null, now = Date.now() } = {}) {
  const count = Number(accepted || 0);
  if (count >= THROTTLE_AFTER_ACCEPTED) {
    const oldestTime = Date.parse(oldest || "");
    const elapsed = Number.isFinite(oldestTime) ? Math.max(0, now - oldestTime) : 0;
    return { action: "throttled", riskLevel: 0, riskFlags: [], retryAfter: Math.max(60, Math.ceil((NETWORK_WINDOW_MS - elapsed) / 1000)) };
  }
  if (count >= FLAG_AFTER_ACCEPTED) return { action: "flagged", riskLevel: 1, riskFlags: ["shared_network_volume"], retryAfter: 0 };
  return { action: "accepted", riskLevel: 0, riskFlags: [], retryAfter: 0 };
}

export async function onRequestPost({ request, env }) {
  let device;
  try {
    const db = pollDb(env);
    if (!db) return pollJson({ error: "Poll storage is not configured." }, 503);
    const body = await request.json().catch(() => ({}));
    const pollId = cleanText(body.pollId, 100);
    const requestedChoices = [...new Set((Array.isArray(body.optionIds) ? body.optionIds : []).map((value) => cleanText(value, 100)).filter(Boolean))];
    const turnstile = await verifyTurnstile(request, env, cleanText(body.turnstileToken, 3000));
    if (!turnstile.ok) return pollJson({ error: turnstile.error }, 400);

    const poll = await db.prepare("SELECT * FROM polls WHERE id = ?").bind(pollId).first();
    if (!poll || pollState(poll) !== "open") return pollJson({ error: "This poll is not open for voting." }, 409);
    if (!requestedChoices.length || (!poll.allow_multiple && requestedChoices.length !== 1)) {
      return pollJson({ error: poll.allow_multiple ? "Select at least one answer." : "Select one answer." }, 400);
    }

    const validOptions = await db.prepare(`SELECT id FROM poll_options WHERE poll_id = ? AND id IN (${requestedChoices.map(() => "?").join(",")})`).bind(pollId, ...requestedChoices).all();
    if ((validOptions.results || []).length !== requestedChoices.length) return pollJson({ error: "One or more selected answers are invalid." }, 400);

    const user = await sleeperUser(body.sleeperUsername);
    if (!user) return pollJson({ error: "That Sleeper account could not be verified." }, 400);
    if (body.sleeperUserId && String(body.sleeperUserId) !== user.userId) return pollJson({ error: "The Sleeper account changed. Please look it up again." }, 409);

    const nowDate = new Date();
    const now = nowDate.toISOString();
    const ipHash = await pollNetworkIdentity(request, env);
    let riskLevel = 0;
    let riskFlags = [];
    if (ipHash) {
      const windowStart = new Date(nowDate.getTime() - NETWORK_WINDOW_MS).toISOString();
      const activity = await db.prepare("SELECT COUNT(*) AS count, MIN(created_at) AS oldest FROM poll_security_events WHERE poll_id = ? AND ip_hash = ? AND action IN ('accepted', 'flagged') AND created_at >= ?")
        .bind(pollId, ipHash, windowStart).first();
      const accepted = Number(activity?.count || 0);
      const decision = networkVoteDecision({ accepted, oldest: activity?.oldest, now: nowDate.getTime() });
      if (decision.action === "throttled") {
        const retryAfter = decision.retryAfter;
        await db.prepare("INSERT INTO poll_security_events (id, poll_id, sleeper_user_id, sleeper_username, ip_hash, action, detail, created_at) VALUES (?, ?, ?, ?, ?, 'throttled', ?, ?)")
          .bind(uuid(), pollId, user.userId, user.username, ipHash, `${accepted} accepted votes in rolling window`, now).run();
        return pollJson({ error: "Voting from this network is temporarily limited because several votes were submitted recently. Please try again later.", code: "NETWORK_THROTTLED", retryAfterSeconds: retryAfter }, 429, { "retry-after": String(retryAfter) });
      }
      riskLevel = decision.riskLevel;
      riskFlags = decision.riskFlags;
    }

    device = await deviceIdentity(request, env, { create: true });
    const voteId = uuid();
    const statements = [
      db.prepare("INSERT INTO poll_votes (id, poll_id, sleeper_user_id, sleeper_username, sleeper_display_name, sleeper_avatar, device_hash, ip_hash, risk_level, risk_flags_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(voteId, pollId, user.userId, user.username, user.displayName, user.avatar, device.hash, ipHash || "", riskLevel, JSON.stringify(riskFlags), now),
      ...requestedChoices.map((optionId) => db.prepare("INSERT INTO poll_vote_choices (vote_id, option_id) VALUES (?, ?)").bind(voteId, optionId)),
    ];
    if (ipHash) statements.push(db.prepare("INSERT INTO poll_security_events (id, poll_id, sleeper_user_id, sleeper_username, ip_hash, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(uuid(), pollId, user.userId, user.username, ipHash, riskLevel ? "flagged" : "accepted", riskLevel ? "Shared network submitted more than three accepted votes in one hour" : "", now));
    await db.batch(statements);
    return pollJson({ ok: true, voteId, voter: user }, 201, device.cookie ? { "set-cookie": device.cookie } : {});
  } catch (error) {
    const message = String(error?.message || error || "");
    const headers = device?.cookie ? { "set-cookie": device.cookie } : {};
    if (/UNIQUE constraint failed: poll_votes\.poll_id, poll_votes\.sleeper_user_id/i.test(message)) {
      return pollJson({ error: "That Sleeper account has already voted in this poll.", code: "SLEEPER_ALREADY_VOTED" }, 409, headers);
    }
    if (/UNIQUE constraint failed: poll_votes\.poll_id, poll_votes\.device_hash/i.test(message)) {
      return pollJson({ error: "A vote has already been submitted from this device for this poll.", code: "DEVICE_ALREADY_VOTED" }, 409, headers);
    }
    return pollJson({ error: "Unable to record the vote. Please try again." }, 500, headers);
  }
}
