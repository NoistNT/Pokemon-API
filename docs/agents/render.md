# Render deployment and agent access

This project deploys to Render as a Node web service (`pokeapi`).

## Deployment contract

- **Build command:** `pnpm install --frozen-lockfile && pnpm build`
- **Start command:** `node dist/main`
- **Runtime:** Node.js 26+ (from `package.json` `engines.node`)
- **Environment variables:** `MONGODB_URI`, `BASE_URL`, `CORS_ORIGIN`, `TOTAL_POKEMONS`, `SEEDER_API_KEY`; see `README.md` and `.env.example`. **Seeding** requires a replica-set-capable MongoDB.

Keep the Render build command in sync with CI: install dependencies from the lockfile, then build. Render does not install dependencies automatically when a custom build command is set, and a cached `node_modules` can hide the missing install until a new dependency is added.

- **Health check path:** `/health` (set on the Render service after the endpoint is deployed).
- **Keep-awake workflow:** `.github/workflows/render-keep-awake.yml` pings `GET /health` every 5 minutes during 12:00–23:59 UTC.

### Render free-tier limits and keep-awake

Render documents these limits for free workspaces:

- A free web service spins down after 15 minutes without inbound traffic; the next request takes about a minute to spin it back up.
- Each workspace receives 750 free instance hours per calendar month, shared across its free web services. If the workspace exhausts them, Render suspends all free web services until the next month.
- Free Render Postgres databases expire after 30 days; pings do not prevent that (this API stores data in MongoDB, not Render Postgres).

The keep-awake workflow keeps the service active for a 12-hour daily window. That uses at most roughly 372 instance hours/month (leaving about half the workspace quota for other free services); outside the window the service spins down and cold-starts on the next request. A 5-minute schedule provides margin for GitHub Actions cron delays while staying below the 15-minute idle timeout.

## Render MCP access

Render's official MCP server is `https://mcp.render.com/mcp`.

Render's OAuth server does not support dynamic client registration, so OpenCode's default OAuth flow fails with:

```text
Incompatible auth server: does not support dynamic client registration
```

Use header-based API key authentication with OAuth disabled in `~/.config/opencode/opencode.json`:

```json
"render": {
  "type": "remote",
  "url": "https://mcp.render.com/mcp",
  "oauth": false,
  "headers": {
    "Authorization": "Bearer {env:RENDER_API_KEY}"
  }
}
```

- Create the API key in the Render Dashboard under Account Settings → API Keys with access to the workspace containing the service.
- Store `RENDER_API_KEY` in `~/.config/environment.d/90-opencode.conf` alongside the other OpenCode keys; never commit it.
- After changing environment variables, fully quit and reopen OpenChamber so its process inherits the new environment. Reloading the config or restarting only the OpenCode service process is not enough for the desktop app.
- Verify with a Render MCP call such as `list_workspaces`; then use `list_services`, `list_deploys`, and `list_logs` to inspect a deploy.
