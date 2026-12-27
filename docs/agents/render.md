# Render deployment and agent access

This project deploys to Render as a Node web service (`pokeapi`).

## Deployment contract

- **Build command:** `pnpm install --frozen-lockfile && pnpm build`
- **Start command:** `node dist/main`
- **Runtime:** Node.js 26+ (from `package.json` `engines.node`)
- **Environment variables:** `MONGODB_URI`, `BASE_URL`, `CORS_ORIGIN`, `TOTAL_POKEMONS`, `SEEDER_API_KEY`; see `README.md` and `.env.example`. **Seeding** requires a replica-set-capable MongoDB.

Keep the Render build command in sync with CI: install dependencies from the lockfile, then build. Render does not install dependencies automatically when a custom build command is set, and a cached `node_modules` can hide the missing install until a new dependency is added.

- **Health check path:** `/health` (set on the Render service after the endpoint is deployed).

### Render free-tier limits and keeping the service warm

Render documents these limits for free workspaces:

- A free web service spins down after 15 minutes without inbound traffic; the next request takes about a minute to spin it back up.
- Each workspace receives 750 free instance hours per calendar month, shared across its free web services. If the workspace exhausts them, Render suspends all free web services until the next month.
- Free Render Postgres databases expire after 30 days; pings do not prevent that (this API stores data in MongoDB, not Render Postgres).

`pokeapi` stays warm through an external UptimeRobot free HTTP monitor that requests `GET https://pokeapi-7tx2.onrender.com/health` every 5 minutes and expects `200 OK`. This lives outside the repo, so it does not depend on GitHub Actions schedules or repository activity. The 5-minute interval is comfortably below Render's 15-minute idle timeout.

Keeping `pokeapi` awake 24/7 uses up to ~744 of the workspace's 750 free instance hours in a 31-day month. `ricknmortyback` is left untouched; any meaningful traffic to it could push the shared workspace over the cap and suspend all free services until the next month. If the external monitor stops, the API simply falls back to Render's normal idle spin-down and cold start.

## Render MCP access

Render's official MCP server is `https://mcp.render.com/mcp`.

Render's OAuth server does not support dynamic client registration, so OpenCode's default OAuth flow fails with:

```text
Incompatible auth server: does not support dynamic client registration
```

Use header-based API key authentication with OAuth disabled in this project's `opencode.json` (project-local so the Render MCP server is only loaded for Pokemon-API):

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
