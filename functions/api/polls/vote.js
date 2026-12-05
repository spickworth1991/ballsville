import { cleanText, deviceIdentity, pollDb, pollJson, pollState, sleeperUser, uuid, verifyTurnstile } from "../../_lib/polls.js";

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

    device = await deviceIdentity(request, env, { create: true });
    const voteId = uuid();
    const now = new Date().toISOString();
    await db.batch([
      db.prepare("INSERT INTO poll_votes (id, poll_id, sleeper_user_id, sleeper_username, sleeper_display_name, sleeper_avatar, device_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(voteId, pollId, user.userId, user.username, user.displayName, user.avatar, device.hash, now),
      ...requestedChoices.map((optionId) => db.prepare("INSERT INTO poll_vote_choices (vote_id, option_id) VALUES (?, ?)").bind(voteId, optionId)),
    ]);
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
