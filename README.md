# PickL.lol

## Architecture overview and README

PickL.lol is a collection-scoped League of Legends tournament, match-processing, and analytics platform. It combines a SvelteKit web application, a Python OCR pipeline, a durable MongoDB/GridFS parser workflow, and an independently deployable Discord Gateway service.

## Architecture at a glance

~~~mermaid
flowchart LR
    User[Browser] --> Edge[Cloudflare]
    Edge --> Proxy[Caddy]
    Proxy --> Web[SvelteKit Node app]
    Discord[Discord.py Gateway] -->|HMAC internal API| Web
    Web --> Mongo[(MongoDB)]
    Web --> GridFS[(GridFS)]
    Web --> Redis[(Upstash Redis cache)]
    Web --> Riot[Riot APIs / CommunityDragon]
    GridFS --> Jobs[Parser worker]
    Jobs --> OCR[OpenCV + Tesseract]
    OCR --> Mongo
~~~

Cloudflare is the edge layer: DNS, reverse proxying, TLS, and selected CDN caching for public Riot image routes. Caddy proxies traffic to the Dockerized Node application. Cloudflare is not the application database, queue, or primary file store.

MongoDB is the source of truth. GridFS stores uploaded screenshots. Upstash Redis is an optional cache and version-counter layer; it is not the parser queue.

## System at a glance

| Component | Owns | Runtime | Main dependencies |
|---|---|---|---|
| frontend | Web UI, authentication, API routes, analytics, administration | SvelteKit, Svelte 5, Node.js | MongoDB, GridFS, Redis, Riot APIs |
| discord-bot | Discord commands, guild setup, lobby imports, draft handoffs | Python 3.12, discord.py | SvelteKit internal API |
| lol-screenshot-parser | OCR and stable postgame JSON extraction | Python 3.11 | OpenCV, Tesseract, FastAPI |
| parser worker | Durable background parsing and retry/recovery | Docker, Node.js, Python | MongoDB, GridFS |
| Cloudflare + Caddy | DNS, edge proxying, origin TLS, selected asset caching | Edge + container proxy | Docker deployment |

## Core data flows

### Screenshot processing

| Stage | Component | Result |
|---|---|---|
| 1 | Browser and SvelteKit API | Validate the upload and create a parser job |
| 2 | GridFS | Persist the screenshot files |
| 3 | MongoDB parse_jobs collection | Record queued state and job metadata |
| 4 | Parser worker | Atomically claim a lease and download the files |
| 5 | Python parser | Run OpenCV/Tesseract extraction |
| 6 | MongoDB | Store JSON output, diagnostics, attempts, and final state |

Jobs use atomic claims, lease IDs, lock expiry, retry limits, guarded state transitions, cancellation handling, and expired-lock recovery. This allows processing to continue safely after a worker or process restart.

### Discord requests

The Discord service owns Discord-facing interaction behavior, but not business authorization or persistence. It calls SvelteKit over the private Docker network. Requests are protected with HMAC-SHA256 signatures, timestamp freshness checks, replay protection, request IDs, idempotent mutations, and validated payloads.

The bot does not connect directly to MongoDB, Redis, Riot, or Discord OAuth.

### Cache behavior

SvelteKit uses versioned Redis keys for frequently-read collection, match, bracket, statistics, Pick’Ems, administrative-log, and Riot-asset data. Redis can be unavailable without making it the only copy of important data; the application falls back to MongoDB or direct computation.

## Repository map

| Path | Purpose |
|---|---|
| frontend/src/routes | SvelteKit pages and server API routes |
| frontend/src/lib/components | Reusable Svelte UI |
| frontend/src/lib/server/mongo | MongoDB repositories and domain services |
| frontend/src/lib/server/redis.ts | Upstash Redis client and helpers |
| frontend/src/lib/server/cache.ts | Versioned application cache |
| frontend/scripts/parser-worker.ts | MongoDB/GridFS parser worker |
| discord-bot/src/pickl_bot | Discord Gateway application |
| lol-screenshot-parser/lol_screenshot_parser | Python parser package |
| lol-screenshot-parser/tests | OCR, API, fixture, and robustness tests |
| Dockerfile.parser-worker | Worker image definition |

## Product capabilities

| Area | Description |
|---|---|
| Collections | Collection workspaces, membership, roles, and administration |
| Match analytics | Searchable match history plus player, champion, and team statistics |
| Tournament tools | Draft boards, brackets, tournament administration, and Pick’Ems |
| Imports | Four-image postgame screenshot imports and Riot profile imports |
| Discord | Guild setup, in-house lobby imports, draft handoffs, and player profiles |

## Technology stack

| Layer | Technologies |
|---|---|
| Web | SvelteKit, Svelte 5, TypeScript, Vite, Tailwind CSS |
| Quality | Vitest, Playwright component tests, Storybook, ESLint, Prettier |
| Data | MongoDB, GridFS, MongoDB Atlas Search where configured, Upstash Redis |
| OCR | Python, OpenCV, Tesseract, Pillow, FastAPI, Pydantic |
| Services | discord.py, Docker, Docker Compose, Caddy, Cloudflare |

## Local development

The services have separate environments. The parser uses Python 3.11, the Discord service uses Python 3.12, and the frontend is built for Node.js 22 or newer.

<details>
<summary>Frontend setup and commands</summary>

~~~bash
cd frontend
npm ci
npm run dev -- --host localhost --port 5173 --strictPort
~~~

The local application runs at http://localhost:5173. This exact host and port are important for Discord OAuth configuration.

~~~bash
npm run check
npm run test
npm run test:unit
npm run test:components
npm run lint
npm run format:check
npm run validate
npm run build
npm run preview
~~~

</details>

<details>
<summary>Parser setup and commands</summary>

~~~bash
cd lol-screenshot-parser
python -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e ".[dev]"
~~~

Windows PowerShell activation:

~~~powershell
.venv\Scripts\Activate.ps1
~~~

Run a parse:

~~~bash
python cli.py \
  --images path/to/screenshots \
  --config path/to/config.json \
  --out result.json
~~~

Run evaluation and tests:

~~~bash
python -m lol_screenshot_parser.eval --all
pytest
ruff check .
~~~

Tesseract must be installed and available on PATH, or configured explicitly through the parser environment.

</details>

<details>
<summary>Discord bot setup and commands</summary>

~~~bash
cd discord-bot
python -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e ".[dev]"
cp .env.example .env
pickl-bot
~~~

Windows PowerShell activation and environment copy:

~~~powershell
.venv\Scripts\Activate.ps1
Copy-Item .env.example .env
~~~

The bot requires a matching SvelteKit internal API secret and should not receive direct MongoDB or Redis credentials.

</details>

<details>
<summary>Parser worker</summary>

Build the worker image from the repository root:

~~~bash
docker build -f Dockerfile.parser-worker -t pickl-parser-worker .
~~~

The worker must use the same MongoDB connection and database configuration as the web application. It reads parser inputs from GridFS and writes job results to MongoDB.

</details>

## Configuration

Create environment files per service. Do not commit secrets. The frontend currently does not have one universal checked-in environment template because the web app, worker, parser, and Discord service have separate deployment responsibilities.

| Service | Configuration | Purpose |
|---|---|---|
| frontend | MONGODB_URI and database settings | Primary persistence |
| frontend | SESSION_SECRET | Session and cookie signing |
| frontend | DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, DISCORD_REDIRECT_URI | Discord OAuth |
| frontend | PICKL_INTERNAL_API_SECRET | Authenticated bot-to-web requests |
| frontend | UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN | Optional cache |
| frontend | PUBLIC_PARSER_API_URL | Optional separately hosted parser API |
| frontend | Riot credentials and application origin | Riot integrations and deployment |
| discord-bot | DISCORD_BOT_TOKEN | Discord Gateway authentication |
| discord-bot | PICKL_API_BASE_URL | SvelteKit internal API address |
| discord-bot | PICKL_INTERNAL_API_SECRET | HMAC request authentication |
| parser / worker | Tesseract, upload, MongoDB, GridFS, polling, timeout, lock, and retry settings | OCR and durable processing |

Production environment files are injected by the deployment system rather than committed to the repository.

## Production deployment

~~~text
Cloudflare -> Caddy -> pickl-web (SvelteKit Node container)
                                      |
                                      +--> MongoDB / GridFS
                                      +--> Upstash Redis
                                      +--> Riot APIs

Discord Gateway ---------------------> private HMAC API
Parser worker -----------------------> MongoDB / GridFS
~~~

The web container listens on port 3000. The production Compose setup uses a private external Docker network named pickl-internal. The Discord service is deployed separately and communicates with the web container through that network.

The direct parser API and durable worker may be deployed separately. The HTTP service can be exposed through Caddy when required; the worker should remain private and should not be used as a public upload endpoint.

Cloudflare should use Full (strict) TLS and a narrowly scoped cache rule for public Riot asset routes. Authenticated application responses and parser-job responses must not be edge-cached. This is a Node/Docker deployment behind Cloudflare, not a Cloudflare Pages or Workers deployment.

## Testing and quality

| Service | Required checks |
|---|---|
| frontend | npm run validate, npm run test, npm run build |
| lol-screenshot-parser | pytest, Ruff, golden fixture evaluation |
| discord-bot | pytest, Ruff, mypy, Bandit |

The parser suite covers exact fixture output, crop tolerance, missing pages and rows, duration parsing, diagnostics, API behavior, and structural validation. Golden fixtures should remain exact before parser changes are merged.

## Parser quality contract

Parser output is both extracted data and an extraction-quality result:

~~~json
{
  "result": {},
  "diagnostics": {
    "status": "healthy",
    "issues": [],
    "observations": []
  }
}
~~~

| Status | Meaning |
|---|---|
| healthy | Required winner, date, duration, player layout, and statistics are present |
| review | Output exists, but fields, cells, geometry, or numeric consistency require review |
| invalid | Required pages, team anchors, player rows, or structural elements are unusable |

Adaptive header recovery is informational and does not lower an otherwise healthy result. Physically removed information cannot be recovered. Crops that remove rows, columns, labels, or required metadata should be reported rather than silently normalized.

The CLI option --require-healthy writes available artifacts and exits with status code 3 when the status is not healthy.

## Reliability and security boundaries

| Boundary | Design |
|---|---|
| Persistence | MongoDB is the source of truth; GridFS stores parser inputs |
| Cache | Redis is optional and never the only copy of important data |
| Job execution | Leases, guarded transitions, retries, cancellation, and expired-lock recovery |
| Discord integration | HMAC signatures, freshness checks, replay protection, idempotency, validated payloads |
| Authorization | SvelteKit owns collection-scoped authorization and business mutations |
| Edge caching | Only explicitly public asset routes are cacheable |
| Secrets | Tokens, OAuth credentials, database URLs, and Redis credentials stay outside version control |

## Known limitations

The parser expects the supported League postgame screenshot layouts. Vertical removal of client navigation is supported when required information remains visible. Side cropping, bottom cropping, or removal of player rows, columns, labels, or metadata is unsafe.

The parser worker currently uses MongoDB polling rather than change streams or autoscaling. Redis improves response time but is not required for correctness. Local benchmark results are measurements for development and are not production latency guarantees.

## Contributing

Before opening a pull request, run the checks for each service you changed:

~~~bash
cd frontend
npm run validate
npm run test
npm run build

cd ../lol-screenshot-parser
pytest
ruff check .

cd ../discord-bot
pytest
ruff check .
~~~

Keep changes scoped to the service they affect. When changing shared contracts, update the corresponding TypeScript types, Python models, parser fixtures, diagnostics, and operational configuration. Do not commit generated output, local environment files, OCR debug artifacts, uploaded screenshots, or credentials.
