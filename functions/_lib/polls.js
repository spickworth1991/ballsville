const encoder = new TextEncoder();

export function pollDb(env) {
  return env.POLLS_DB || env.polls_db || null;
}

export function pollJson(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export function cleanText(value, max = 500) {
  return String(value ?? "").trim().slice(0, max);
}

export function slugify(value) {
  return cleanText(value, 100).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

export function uuid() {
  return crypto.randomUUID();
}

function bytesToHex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function sha256(value) {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(String(value)))));
}

export function cookieValue(request, name) {
  const cookie = request.headers.get("cookie") || "";
  return cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1) || "";
}

export async function deviceIdentity(request, env, { create = false } = {}) {
  let id = cookieValue(request, "ballsville_poll_device");
  let fresh = false;
  if (!/^[a-f0-9-]{20,80}$/i.test(id)) {
    if (!create) return { hash: null, cookie: null };
    id = uuid();
    fresh = true;
  }
  const secret = env.POLL_DEVICE_SECRET || env.ADMIN_AUTH_SECRET;
  if (!secret) throw new Error("POLL_DEVICE_SECRET is not configured.");
  return {
    hash: await sha256(`${secret}:${id}`),
    cookie: fresh ? `ballsville_poll_device=${id}; Path=/; ${new URL(request.url).protocol === "https:" ? "Secure; " : ""}HttpOnly; SameSite=Lax; Max-Age=31536000` : null,
  };
}

export async function pollNetworkIdentity(request, env) {
  const ip = cleanText(request.headers.get("CF-Connecting-IP"), 100);
  if (!ip) return null;
  const secret = env.POLL_DEVICE_SECRET || env.ADMIN_AUTH_SECRET;
  if (!secret) throw new Error("POLL_DEVICE_SECRET is not configured.");
  return sha256(`${secret}:poll-network:${ip}`);
}

export async function verifyTurnstile(request, env, token) {
  if (!env.TURNSTILE_SECRET_KEY) return { ok: true, skipped: true };
  if (!token) return { ok: false, error: "Please complete the security check." };
  const form = new FormData();
  form.set("secret", env.TURNSTILE_SECRET_KEY);
  form.set("response", token);
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) form.set("remoteip", ip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
  const result = await response.json().catch(() => ({}));
  return result.success ? { ok: true } : { ok: false, error: "The security check failed. Please try again." };
}

export async function sleeperUser(username) {
  const value = cleanText(username, 50);
  if (!value) return null;
  const response = await fetch(`https://api.sleeper.app/v1/user/${encodeURIComponent(value)}`, {
    headers: { "user-agent": "BallsvillePolls/1.0" },
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  if (!user?.user_id || !user?.username) return null;
  return {
    userId: String(user.user_id),
    username: cleanText(user.username, 50),
    displayName: cleanText(user.display_name || user.username, 80),
    avatar: cleanText(user.avatar, 100),
  };
}

export function pollState(poll, now = Date.now()) {
  if (!poll || poll.status === "draft") return "draft";
  if (poll.status === "closed") return "closed";
  const starts = poll.starts_at ? new Date(poll.starts_at).getTime() : null;
  const ends = poll.ends_at ? new Date(poll.ends_at).getTime() : null;
  if (Number.isFinite(starts) && now < starts) return "scheduled";
  if (Number.isFinite(ends) && now >= ends) return "closed";
  return "open";
}

export function publicPoll(poll, options, { results = null, ownVote = null } = {}) {
  return {
    id: poll.id,
    slug: poll.slug,
    question: poll.question,
    description: poll.description,
    imageKey: poll.image_key || "",
    state: pollState(poll),
    startsAt: poll.starts_at,
    endsAt: poll.ends_at,
    allowMultiple: Boolean(poll.allow_multiple),
    resultsVisibility: poll.results_visibility,
    options: options.map((option) => ({
      id: option.id,
      label: option.label,
      position: option.position,
      ...(results ? { votes: Number(results.get(option.id) || 0) } : {}),
    })),
    totalVotes: results ? [...results.values()].reduce((sum, count) => sum + Number(count || 0), 0) : null,
    hasVoted: Boolean(ownVote),
    ownChoiceIds: ownVote?.choiceIds || [],
    voter: ownVote?.voter || null,
  };
}
