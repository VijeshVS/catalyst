# Reelwise — a Catalyst video recommendation demo

Reelwise uses three Catalyst flags to choose the main recommendations,
show an early-access shelf and start simulated previews. Change the viewer ID
or plan to see the decisions. Dashboard changes take effect on the next request.

## What the flags control

The provisioning script configures these flags in the `dev` environment of the
`Video Recommendations` project.

| Flag | Kind | Dev configuration | What changes in the app |
|---|---|---|---|
| `recommendation-engine` | master switch | On, enabled to all users | Off serves the global trending rail instead of personalized ranking |
| `premium-shelf` | targeting rule | Rule: `plan in [premium, family]` → true | Shows the early-access shelf for Premium and Family plans |
| `autoplay-previews` | percentage rollout | 50%, no rules | Previews start automatically for viewers in buckets 0–49 |

With the engine on, Reelwise uses the viewer ID to seed a simulated match score
for each title and shows the eight highest matches. With the engine off, everyone
sees the same eight most popular titles. The shelf and autoplay decisions work
independently in both modes.

The UI’s **Decision ledger** renders the server-side result for each flag —
including the raw reason code (`ENABLE_ALL_USERS`, `RULE_AND_ROLLOUT`,
`PERCENTAGE_ROLLOUT`, `DEFAULT_VALUE`, `KILL_SWITCH_ACTIVE`, …) and the viewer’s
bucket for the rollout.

## Architecture

```text
app-examples/video-recommendations/
├── app.py                 FastAPI routes, SDK client, static mount
├── catalog.py             22 fictional titles and available plans
├── recommender.py         viewer picks, global trending and early access
├── frontend/
│   ├── index.html         light, dependency-free UI
│   ├── styles.css         ivory / ink / antique-gold theme
│   └── app.js             audience controls, decision ledger, detail dialog
├── scripts/
│   └── provision_demo.py  idempotent account/project/flag/rule/key setup
├── test_recommendations.py  offline API tests with the Catalyst SDK
├── requirements.txt
└── .env.example
```

Request flow:

1. The browser calls `GET /api/recommendations` with the simulated viewer.
2. `app.py` calls `client.refresh()` once. The SDK sends `If-None-Match`; an
   unchanged environment answers `304` and no snapshot body is transferred.
3. The SDK evaluates all three flags locally with
   `refresh_on_evaluate=False`, so three decisions cost one HTTP request.
4. `recommender.py` builds the main list and any early-access shelf locally.
5. The response includes the rail, the premium shelf, the autoplay decision and
   the full flag ledger.

The SDK fails closed. If Catalyst cannot be reached, every flag becomes false,
the API reports `snapshot.degraded`, and the UI shows the fallback banner and
trending rail instead of inventing a decision.

## Run

Run `scripts/provision_demo.py` once to create the demo resources and write the
gitignored `.env` (see [Provisioning](#provisioning)). A checkout that already
has a configured `.env` can skip straight to the commands below.

```bash
cd app-examples/video-recommendations

# Option A: uv (no activation needed)
uv venv
uv pip install -r requirements.txt
uv run uvicorn app:app --reload --port 8002

# Option B: plain venv
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
uvicorn app:app --reload --port 8002
```

Open <http://localhost:8002>. FastAPI’s interactive API docs are at
<http://localhost:8002/docs>, and the SDK/snapshot view is at
<http://localhost:8002/api/health>.

From the repository root, `make dev-video` runs the same app on port 8002.

Run `python -m unittest` from the example directory to test the three decisions
with a mock Catalyst response. The tests require no account or running services.

## Demo walkthrough

1. Choose **Premium** and enter `viewer-1`. You should see personalized picks,
   an early-access shelf and autoplay when you open a title.
2. Switch to **Free**. The shelf disappears. The main list and autoplay stay the same.
3. Enter `viewer-3`. Open a title and press Play to start the preview manually.
   At the default 50% rollout, `viewer-1` falls in bucket 27 and `viewer-3` in bucket 58.
4. Disable `recommendation-engine` in Catalyst and click **Refresh rail**.
   The main list switches to **Trending now**. Changing viewer IDs still affects
   autoplay. Re-enable the engine and refresh to restore personalized picks.

The viewer state is encoded in the URL, so a demo step can be bookmarked or
reopened on another screen.

## Provisioning

`scripts/provision_demo.py` is safe to re-run. It registers or signs in to a
demo account, finds or creates the `Reelwise` organization and
`Video Recommendations` project, creates the three flags, applies each dev state
and targeting rule, and mints one `reelwise-demo` SDK key. Other flags in an
existing project are left untouched and ignored by Reelwise.

```bash
REELWISE_PASSWORD='<demo account password>' \
  uv run --with httpx python scripts/provision_demo.py --write-env
```

The raw SDK key is returned by the API only once, at creation. The script prints
it and, with `--write-env`, writes it to the gitignored `.env`. `REELWISE_PASSWORD`
is required, because the script registers or signs in to a real account on the
deployment. Set `REELWISE_EMAIL`, `REELWISE_ORG`, or `CATALYST_HOST` to target a
different account or deployment.

> The local `.env` also records the demo dashboard login so the walkthrough can
> toggle flags in the hosted UI. Change that password after the demo and never
> commit `.env` or an SDK key.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/` | Light-themed recommendation UI |
| `GET` | `/api/recommendations` | `user_id`, `plan` → rail, shelf, ledger |
| `GET` | `/api/health` | SDK readiness, snapshot version, flag keys, counters |
| `GET` | `/docs` | FastAPI OpenAPI UI |

Example:

```bash
curl -s 'http://localhost:8002/api/recommendations?user_id=viewer-1&plan=premium' \
  | python3 -m json.tool
```

## Evaluation order

Catalyst evaluates kill switch → enable-all → rules by ascending priority →
percentage rollout. The demo deliberately has one flag at each interesting step:

- `recommendation-engine` uses enable-all, so the master switch is visible as a
  kill-switch demonstration.
- `premium-shelf` targets viewers by plan.
- `autoplay-previews` uses a percentage, so sticky bucketing is visible.

The backend never re-implements those decisions. It reads `EvaluationResult`
values from `sdk-catalyst`, which mirrors the server evaluator; the SDK and API
share the same Murmur3 bucketing, so the bucket shown in the UI is the bucket
that decided the flag.
