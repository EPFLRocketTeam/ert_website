# Sveltia CMS GitHub OAuth Proxy

Cloudflare Worker that handles GitHub OAuth sign-in and token refresh for Sveltia CMS at `https://epflrocketteam.ch/admin/`.

## Cloudflare Workers Build Settings

- **Repository**: `EPFLRocketTeam/ert_website`
- **Root directory**: `/tools/sveltia-cms-auth`
- **Build command**: *(none)*
- **Deploy command**: `npx wrangler deploy`

## Environment Variables & Secrets

Configure these under **Worker → Settings → Variables and Secrets**:

- `GITHUB_CLIENT_ID` (Text) — from your GitHub OAuth App or GitHub App
- `GITHUB_CLIENT_SECRET` (Secret) — from your GitHub OAuth App or GitHub App
- `ALLOWED_DOMAINS` (Text) — `epflrocketteam.ch` (comma-separated if you also want preview/staging domains)

## GitHub OAuth App Callback URL

Set the Authorization callback URL to:

```text
https://<your-worker-url>/callback
```

Then set `backend.base_url` in `hugo/static/admin/config.yml` to `https://<your-worker-url>`.
