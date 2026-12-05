# Community Polls setup

The application code expects a Cloudflare D1 binding named `POLLS_DB`.

## Create and bind D1

Authenticate Wrangler, then run:

```powershell
npx.cmd wrangler d1 create ballsville-polls
```

Add the stanza printed by Wrangler to `wrangler.toml`, keeping the binding name exactly `POLLS_DB`. It will look like:

```toml
[[d1_databases]]
binding = "POLLS_DB"
database_name = "ballsville-polls"
database_id = "THE_ID_RETURNED_BY_CLOUDFLARE"
```

Apply the schema:

```powershell
npx.cmd wrangler d1 migrations apply ballsville-polls --remote
```

If the Pages project does not inherit the Wrangler binding automatically, add the same D1 database in Cloudflare Pages under **Settings → Bindings**, using `POLLS_DB` as the variable name, for both Production and Preview. Redeploy after adding a binding.

## Required secret

Add `POLL_DEVICE_SECRET` as an encrypted Pages secret. Use a long random value. If omitted, the API falls back to the existing `ADMIN_AUTH_SECRET`, but a separate secret is preferred.

## Optional Turnstile protection

Create a free Turnstile widget for the production and preview hostnames, then configure:

- Pages secret: `TURNSTILE_SECRET_KEY`
- Build environment variable: `NEXT_PUBLIC_TURNSTILE_SITE_KEY`

Both values must be configured together. If neither is configured, voting still works with Sleeper-account and device uniqueness but without the bot challenge.

## Local Pages development

After adding the D1 stanza, initialize the local database:

```powershell
npm.cmd run build
npm.cmd run dev:polls
```
