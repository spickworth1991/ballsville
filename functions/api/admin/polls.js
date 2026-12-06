import { cleanText, pollDb, pollJson, pollState, slugify, uuid } from "../../_lib/polls.js";

function normalizeDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizedBody(body) {
  const question = cleanText(body.question, 300);
  const slug = slugify(body.slug || question);
  const options = (Array.isArray(body.options) ? body.options : [])
    .map((option, index) => ({ id: cleanText(option?.id, 100) || uuid(), label: cleanText(option?.label ?? option, 200), position: index }))
    .filter((option) => option.label);
  return {
    id: cleanText(body.id, 100), slug, question, description: cleanText(body.description, 3000), imageKey: cleanText(body.imageKey, 500),
    status: ["draft", "published", "closed"].includes(body.status) ? body.status : "draft",
    startsAt: normalizeDate(body.startsAt), endsAt: normalizeDate(body.endsAt),
    allowMultiple: Boolean(body.allowMultiple),
    resultsVisibility: ["always", "after_vote", "after_close"].includes(body.resultsVisibility) ? body.resultsVisibility : "after_vote",
    options,
  };
}

async function fullPoll(db, poll) {
  const [options, voteCount, flaggedCount, throttledCount] = await Promise.all([
    db.prepare("SELECT id, label, position FROM poll_options WHERE poll_id = ? ORDER BY position, id").bind(poll.id).all(),
    db.prepare("SELECT COUNT(*) AS count FROM poll_votes WHERE poll_id = ?").bind(poll.id).first(),
    db.prepare("SELECT COUNT(*) AS count FROM poll_votes WHERE poll_id = ? AND risk_level > 0").bind(poll.id).first(),
    db.prepare("SELECT COUNT(*) AS count FROM poll_security_events WHERE poll_id = ? AND action = 'throttled'").bind(poll.id).first(),
  ]);
  return {
    id: poll.id, slug: poll.slug, question: poll.question, description: poll.description, imageKey: poll.image_key || "",
    status: poll.status, state: pollState(poll), startsAt: poll.starts_at, endsAt: poll.ends_at,
    allowMultiple: Boolean(poll.allow_multiple), resultsVisibility: poll.results_visibility,
    createdAt: poll.created_at, updatedAt: poll.updated_at, voteCount: Number(voteCount?.count || 0),
    flaggedVoteCount: Number(flaggedCount?.count || 0), throttledAttemptCount: Number(throttledCount?.count || 0),
    options: options.results || [],
  };
}

export async function onRequestGet({ env }) {
  try {
    const db = pollDb(env);
    if (!db) return pollJson({ error: "POLLS_DB is not configured." }, 503);
    const result = await db.prepare("SELECT * FROM polls ORDER BY created_at DESC").all();
    return pollJson({ polls: await Promise.all((result.results || []).map((poll) => fullPoll(db, poll))) });
  } catch (error) {
    return pollJson({ error: error?.message || "Unable to load polls." }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const db = pollDb(env);
    if (!db) return pollJson({ error: "POLLS_DB is not configured." }, 503);
    const value = normalizedBody(await request.json().catch(() => ({})));
    if (!value.question || !value.slug || value.options.length < 2) return pollJson({ error: "Add a question and at least two answers." }, 400);
    if (value.startsAt && value.endsAt && value.startsAt >= value.endsAt) return pollJson({ error: "The deadline must be after the opening time." }, 400);
    const id = uuid();
    const now = new Date().toISOString();
    await db.batch([
      db.prepare("INSERT INTO polls (id, slug, question, description, image_key, status, starts_at, ends_at, allow_multiple, results_visibility, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, value.slug, value.question, value.description, value.imageKey, value.status, value.startsAt, value.endsAt, value.allowMultiple ? 1 : 0, value.resultsVisibility, now, now),
      ...value.options.map((option) => db.prepare("INSERT INTO poll_options (id, poll_id, label, position) VALUES (?, ?, ?, ?)").bind(option.id, id, option.label, option.position)),
    ]);
    return pollJson({ ok: true, id, slug: value.slug }, 201);
  } catch (error) {
    const message = String(error?.message || "");
    if (/UNIQUE constraint failed: polls.slug/i.test(message)) return pollJson({ error: "That poll URL slug is already in use." }, 409);
    return pollJson({ error: message || "Unable to create poll." }, 500);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const db = pollDb(env);
    if (!db) return pollJson({ error: "POLLS_DB is not configured." }, 503);
    const value = normalizedBody(await request.json().catch(() => ({})));
    if (!value.id || !value.question || !value.slug || value.options.length < 2) return pollJson({ error: "Add a question and at least two answers." }, 400);
    const existing = await db.prepare("SELECT id FROM polls WHERE id = ?").bind(value.id).first();
    if (!existing) return pollJson({ error: "Poll not found." }, 404);
    const voteCount = await db.prepare("SELECT COUNT(*) AS count FROM poll_votes WHERE poll_id = ?").bind(value.id).first();
    const currentOptions = await db.prepare("SELECT id, label, position FROM poll_options WHERE poll_id = ? ORDER BY position").bind(value.id).all();
    if (Number(voteCount?.count || 0) > 0) {
      const before = (currentOptions.results || []).map((row) => `${row.id}:${row.label}`).join("|");
      const after = value.options.map((row) => `${row.id}:${row.label}`).join("|");
      if (before !== after) return pollJson({ error: "Answer choices cannot be changed after voting begins. Duplicate the poll instead." }, 409);
    }
    const now = new Date().toISOString();
    const statements = [
      db.prepare("UPDATE polls SET slug = ?, question = ?, description = ?, image_key = ?, status = ?, starts_at = ?, ends_at = ?, allow_multiple = ?, results_visibility = ?, updated_at = ? WHERE id = ?")
        .bind(value.slug, value.question, value.description, value.imageKey, value.status, value.startsAt, value.endsAt, value.allowMultiple ? 1 : 0, value.resultsVisibility, now, value.id),
    ];
    if (Number(voteCount?.count || 0) === 0) {
      statements.push(db.prepare("DELETE FROM poll_options WHERE poll_id = ?").bind(value.id));
      statements.push(...value.options.map((option) => db.prepare("INSERT INTO poll_options (id, poll_id, label, position) VALUES (?, ?, ?, ?)").bind(option.id, value.id, option.label, option.position)));
    }
    await db.batch(statements);
    return pollJson({ ok: true });
  } catch (error) {
    const message = String(error?.message || "");
    if (/UNIQUE constraint failed: polls.slug/i.test(message)) return pollJson({ error: "That poll URL slug is already in use." }, 409);
    return pollJson({ error: message || "Unable to update poll." }, 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const db = pollDb(env);
    const id = cleanText(new URL(request.url).searchParams.get("id"), 100);
    if (!db || !id) return pollJson({ error: "Poll storage or ID is missing." }, 400);
    await db.prepare("DELETE FROM polls WHERE id = ?").bind(id).run();
    return pollJson({ ok: true });
  } catch (error) {
    return pollJson({ error: error?.message || "Unable to delete poll." }, 500);
  }
}
