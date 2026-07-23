# PickL Discord bot

This is the independently deployable Python 3.12 Gateway service for PickL. It owns Discord application commands, modals, autocomplete, embeds, and persistent interaction components. It does not connect to MongoDB, Redis, Riot, or Discord OAuth credentials; all collection-scoped behavior is provided by the HMAC-authenticated SvelteKit internal API.

## Local development

Create a virtual environment and install the pinned runtime and development tools:

```powershell
cd discord-bot
python -m venv .venv
.venv\Scripts\python -m pip install --upgrade pip
.venv\Scripts\python -m pip install -e ".[dev]"
Copy-Item .env.example .env
```

Set `DISCORD_BOT_TOKEN`, `PICKL_API_BASE_URL`, and the same 32+ character `PICKL_INTERNAL_API_SECRET` used by the web service. The bot is intentionally limited to the non-privileged Guild intent.

Run the service:

```powershell
$env:DISCORD_BOT_TOKEN='...'
$env:PICKL_INTERNAL_API_SECRET='...'
$env:PICKL_API_BASE_URL='http://localhost:5173'
python -m pickl_bot.bot
```

Command synchronization is always explicit. Use guild synchronization while developing, then global synchronization for production:

```powershell
python -m pickl_bot.sync_commands --mode guild --guild-id 123456789012345678
python -m pickl_bot.sync_commands --mode global
```

## Verification

```powershell
ruff check .
ruff format --check .
mypy src
pytest
bandit -q -r src
pip-audit
docker build -t letsrolldrew/pickl-discord-bot:local .
```

`/healthz` checks the bot process. `/readyz` returns success only after the Discord Gateway is ready and the PickL web/Mongo health endpoint is reachable.

## Deployment

Create the shared network once on a same-host deployment:

```powershell
docker network create pickl-internal
docker compose -f frontend/compose.production.yml up -d
docker compose -f discord-bot/compose.production.yml up -d
```

The default API URL is `http://pickl-web:3000`. For a separate-host deployment, set `PICKL_API_BASE_URL=https://pickl.lol`; the internal API remains HMAC authenticated and must be protected by normal TLS and network controls.

Build and publish an immutable tag, update `PICKL_BOT_TAG`, and deploy:

```powershell
docker build -t letsrolldrew/pickl-discord-bot:1.0.0 discord-bot
docker push letsrolldrew/pickl-discord-bot:1.0.0
docker compose -f discord-bot/compose.production.yml pull
docker compose -f discord-bot/compose.production.yml up -d
```

Inspect operations without printing environment variables:

```powershell
docker compose -f discord-bot/compose.production.yml logs -f pickl-discord-bot
docker inspect --format='{{json .State.Health}}' pickl-discord-bot
```

Rotate `PICKL_INTERNAL_API_SECRET` by updating the web and bot secret files in a coordinated maintenance window, deploying the web first, and immediately restarting the bot. Roll back by restoring the prior immutable image tag and the matching secret, then running `docker compose ... up -d`.

## Discord application rollout

1. Deploy the web internal API with `ORIGIN` or `PUBLIC_APP_URL` and the shared service secret.
2. Deploy the bot on the private network.
3. Sync to the development guild and test setup, lobby import, restart-safe confirm/cancel, draft links, profile autocomplete, pending matches, and screenshot completion.
4. Sync globally and restart the production bot.
5. Confirm the application has no Interactions Endpoint URL and does not request Message Content or Member intent.

Use the same Discord application as PickL OAuth. Install the bot with `bot` and `applications.commands` scopes and only View Channels, Send Messages, and Embed Links permissions.

## Why the bot uses the web service API

PickL intentionally keeps database access, collection authorization, Riot credentials, and application state in the SvelteKit web service. The Discord bot is a Discord-facing client: it handles commands and interaction UI, then calls the web service through the authenticated internal API for collection-scoped work. This gives us one source of truth and avoids duplicating persistence, session logic, and sensitive database credentials in the bot. Because the bot already depends on the site to perform its useful operations, sharing the same availability boundary is an acceptable tradeoff for this deployment; if the web service is unavailable, bot commands can fail gracefully instead of maintaining a second inconsistent data store.
