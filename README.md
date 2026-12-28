# Catalyst

[![Render deploy](https://github.com/VijeshVS/catalyst/actions/workflows/render-deploy-status.yml/badge.svg?branch=main)](https://github.com/VijeshVS/catalyst/actions/workflows/render-deploy-status.yml)

A feature flag control plane. Ship features with confidence: kill switches, percentage
rollouts, and rule-based targeting, served from a version-validated snapshot so a flag check
is a single conditional request and a local decision.

- **Website** — https://catalyst-service.vercel.app
- **Reelwise frontend** — [https://reelwise-demo.vercel.app/](https://reelwise-demo.vercel.app/)
- **Runnable Python app** — [Reelwise video recommendation demo](app-examples/video-recommendations/README.md)

---

## Reelwise — Catalyst SDK in action

[Open the Reelwise demo](https://reelwise-demo.vercel.app/) to change the viewer ID and plan, inspect the decision ledger, and see how feature flags change the recommendation experience.

| Flag | Demo behavior | What it demonstrates |
|---|---|---|
| `recommendation-engine` | On shows personalized picks; off shows global trending titles. | A master switch for a feature release. |
| `premium-shelf` | Shows the early-access shelf for Premium and Family plans. | Attribute-based targeting with the viewer's plan. |
| `autoplay-previews` | Automatically starts previews for the 50% rollout cohort. | Sticky percentage rollout using the viewer ID. |

### How Reelwise uses the SDK

The FastAPI backend creates a `CatalystClient` with the project ID, SDK key and environment from configuration. It sets `refresh_on_evaluate=False`. For each recommendation request, it calls `refresh()` once, scopes the client to the viewer and plan, then evaluates all three flags locally.

```python
client.refresh()
viewer = client.for_user(user_id, {"plan": plan_value})
results = {key: viewer.evaluate(key) for key in (
    "recommendation-engine", "premium-shelf", "autoplay-previews"
)}
```

The refresh uses the cached ETag when available. An unchanged snapshot returns `304`; a changed one returns the new configuration. The SDK evaluates the flags in memory, and Reelwise uses the values to build the response and the decision ledger. This demo refreshes per request rather than running a background refresh thread. If refresh fails, the SDK fails closed and Reelwise serves its fallback rail.

See the [Reelwise guide](app-examples/video-recommendations/README.md) and [implementation](app-examples/video-recommendations/app.py) for setup and details.

## Presentation guide

Catalyst separates feature deployment from release. Teams configure flags in the dashboard, and applications use the Python SDK to decide which experience to serve. Use the following flows to explain the system during a presentation.

### Things to know

| Concept | Explanation |
|---|---|
| Feature flag | A named control for a feature, scoped to a project and configured per environment. |
| Kill switch | Disabling the flag returns false before any other check. |
| Enable to all | Returns true for everyone when the kill switch is off. |
| Targeting | Rules run in ascending priority order. Conditions in a rule are ANDed. |
| Murmur3 | A fast, deterministic, non-cryptographic hash of `flag_key:user_id`. The unsigned hash modulo 100 gives a bucket from 0 to 99. |
| Sticky rollout | A bucket stays stable for the same flag and user. Increasing the percentage includes more buckets. |
| Snapshot | Versioned flag configuration for one project environment, held in SDK memory after a successful fetch. |
| ETag | Identifies the environment version. Matching `If-None-Match` returns 304 without a snapshot body. |
| Redis | Caches resolved snapshots. PostgreSQL holds the authoritative configuration. |
| JWT and SDK key | Dashboard users authenticate with JWTs. Applications send the full SDK key in `X-SDK-Key`. Keys are stored as SHA-256 hashes. |
| Audit log | Records authenticated configuration changes and their actors. |
| Eventual consistency | A running SDK sees changes after a successful refresh. The interval and network availability affect propagation. |

### 1. Registration and login

```mermaid
sequenceDiagram
    actor User
    participant UI as React dashboard
    participant API as FastAPI
    participant DB as PostgreSQL
    User->>UI: Register or sign in
    UI->>API: POST /api/v1/auth/register or /login
    API->>DB: Create user with password hash or look up user
    DB-->>API: User record
    Note over API: Verify password on login
    API-->>UI: User, access JWT, refresh JWT
    Note over UI: Access token in memory, refresh token in localStorage
    UI-->>User: Open workspace
```

### 2. Session refresh

```mermaid
sequenceDiagram
    participant UI as React API client
    participant API as FastAPI
    UI->>API: Request with access token
    API-->>UI: 401
    UI->>API: POST /api/v1/auth/refresh
    alt Valid refresh token
        API-->>UI: New tokens
        UI->>API: Retry original request once
        API-->>UI: Data
    else Refresh fails
        UI->>UI: Clear session and notify auth context
        UI-->>UI: Redirect to login
    end
```

Concurrent requests share the refresh operation. Protected routes also restore a session using the saved refresh token on page load.

### 3. Organization and project creation

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Dashboard
    participant API as FastAPI
    participant DB as PostgreSQL
    Admin->>UI: Create organization
    UI->>API: POST /api/v1/organizations
    API->>DB: Insert organization with owner ID
    API-->>UI: Organization
    Admin->>UI: Create project
    UI->>API: POST /api/v1/organizations/{id}/projects
    API->>DB: Verify ownership and insert project
    API->>DB: Create dev, staging, prod
    API->>DB: Commit
    API-->>UI: Project details
```

The organization owns projects. Each project has isolated environments and flag configurations.

### 4. Flag creation

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Dashboard
    participant API as FastAPI
    participant DB as PostgreSQL
    participant R as Redis
    Admin->>UI: Create new-checkout
    UI->>API: POST /api/v1/flags?project_id=P
    API->>DB: Verify ownership and unique flag key
    API->>DB: Insert flag and environment states at 0%
    API->>DB: Increment environment versions
    API->>R: Invalidate project snapshots
    API->>DB: Insert audit entry and commit
    API-->>UI: Created flag
```

New flags start at 0% rollout. Version changes tell SDKs to fetch updated configuration.

### 5. Rollout and kill switch updates

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Dashboard
    participant API as FastAPI
    participant DB as PostgreSQL
    participant R as Redis
    participant SDK as Application SDK
    Admin->>UI: Change rollout or kill switch
    UI->>API: PATCH /flags/{key}/environments/{env}?project_id=P
    API->>DB: Validate ownership and update state
    API->>DB: Increment environment version
    API->>R: Invalidate snapshot
    API->>DB: Write audit log and commit
    API-->>UI: Updated state
    SDK->>API: Next bootstrap refresh
    API-->>SDK: Updated snapshot when version differs
    SDK->>SDK: Replace local snapshot
```

The kill switch takes effect in an SDK after its next successful refresh. The checked-in version increment uses a read and Python increment. Concurrent writes can lose increments. Database-side atomic increments are the recommended fix.

### 6. Targeting rules

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Rule builder
    participant API as FastAPI
    participant DB as PostgreSQL
    participant R as Redis
    Admin->>UI: Set plan in [premium, family]
    UI->>UI: Preview condition match
    UI->>API: POST flag environment rules
    API->>API: Validate conditions and operators
    API->>DB: Insert rule with priority
    API->>DB: Increment environment version
    API->>R: Invalidate snapshot
    API->>DB: Record audit and commit
    API-->>UI: Created rule
```

A rule matches when all its conditions match. The first matching rule wins. If rules exist and none match, the result is false. A matched rule's `serve` value is returned inside the rollout bucket and its opposite outside.

### 7. SDK bootstrap and background refresh

```mermaid
sequenceDiagram
    participant App as Customer application
    participant SDK as Python SDK
    participant API as Catalyst API
    participant DB as PostgreSQL
    participant R as Redis
    App->>SDK: Construct client with refresh_on_evaluate=False
    Note over SDK: Construction performs no network I/O
    App->>SDK: refresh()
    SDK->>API: GET /bootstrap with X-SDK-Key
    API->>DB: Authenticate key and read environment version
    API->>R: Read matching snapshot
    alt Cache miss
        API->>DB: Load flags, states and rules
        API->>R: Store snapshot with TTL
    end
    API-->>SDK: 200 snapshot and ETag
    SDK->>SDK: Store snapshot in memory
    App->>SDK: start_auto_refresh(interval=30)
    loop Background thread
        SDK->>API: GET /bootstrap with If-None-Match
        API->>DB: Authenticate and read version
        alt Version unchanged
            API-->>SDK: 304 Not Modified
            SDK->>SDK: Keep snapshot
        else Version changed
            API->>R: Check versioned cache
            Note over API,DB: Rebuild from PostgreSQL on miss
            API-->>SDK: 200 new snapshot and ETag
            SDK->>SDK: Replace snapshot
        end
    end
```

The default is `refresh_on_evaluate=True`. Set it to false and explicitly start background refresh to keep checks local. Bootstrap query parameters are `project_id` and `env`. The SDK sends `Accept: application/json` and `X-SDK-Key`, plus `If-None-Match` after receiving an ETag.

### 8. Local flag evaluation

```mermaid
sequenceDiagram
    actor User
    participant App as Customer application
    participant SDK as Python SDK
    participant Memory as Snapshot
    User->>App: Open checkout
    App->>SDK: is_enabled("new-checkout", user_id="alice", attributes={"plan":"premium"})
    SDK->>Memory: Find flag
    Memory-->>SDK: Switches, rules, percentage
    SDK->>SDK: Check kill switch
    SDK->>SDK: Check enable-all
    SDK->>SDK: Match rules by priority
    SDK->>SDK: Compare bucket with percentage
    SDK-->>App: Boolean decision
    App-->>User: Selected checkout experience
```

The evaluator exits early for switches or unmatched rules. `evaluate()` also returns a reason and matched rule ID. In local-only mode the check makes no network request.

### 9. Sticky rollout with Murmur3

```mermaid
sequenceDiagram
    participant SDK
    participant Hash as Murmur3 x86_32
    SDK->>Hash: UTF-8 encode new-checkout:alice and hash
    Hash-->>SDK: Unsigned 32-bit hash
    SDK->>SDK: hash modulo 100 gives bucket
    SDK->>SDK: bucket less than rollout percentage?
    Note over SDK: Same input produces the same bucket on every check
```

Illustrative buckets at 25% and 50% rollout

| User | Bucket | 25% | 50% |
|---|---:|---|---|
| Alice | 7 | true | true |
| Bob | 61 | false | false |
| Charlie | 17 | true | true |
| David | 44 | false | true |

These buckets illustrate the comparison. Actual buckets depend on the exact flag key and user ID. Murmur3 is unsuitable for password hashing.

### 10. Server-side evaluation

```mermaid
sequenceDiagram
    participant App as Application
    participant API as FastAPI
    participant DB as PostgreSQL
    participant R as Redis
    App->>API: POST /evaluate?project_id=P with flag and context
    API->>DB: Authenticate and resolve environment
    API->>R: Load versioned snapshot
    alt Cache miss
        API->>DB: Load flag configuration
        API->>R: Cache snapshot
    end
    API->>API: Evaluate flag with supplied context
    API-->>App: Value, reason, rule ID
```

`/batch-evaluate` applies the same evaluation to multiple flags using one context.

### 11. SDK key creation

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Dashboard
    participant API as FastAPI
    participant DB as PostgreSQL
    participant SDK
    Admin->>UI: Create environment SDK key
    UI->>API: POST /projects/{id}/keys
    API->>API: Generate random key and SHA-256 hash
    API->>DB: Store hash and metadata
    API-->>UI: Raw key shown once
    Admin->>SDK: Configure raw key
    SDK->>API: Bootstrap with X-SDK-Key
    API->>DB: Match hash and check project scope
    API-->>SDK: Authorized snapshot
```

Use separate keys per environment. Verify the deployed API's scope enforcement before claiming environment isolation.

### 12. Refresh failure and recovery

```mermaid
sequenceDiagram
    participant App
    participant SDK
    participant API as Catalyst API
    SDK->>API: Refresh snapshot
    API--xSDK: Timeout or error
    SDK->>SDK: Mark read failed
    App->>SDK: is_enabled(flag)
    SDK-->>App: False
    Note over SDK: Failed reads use a backoff window
    SDK->>API: Later refresh
    API-->>SDK: 200 or 304
    SDK->>SDK: Clear read-failed state
    App->>SDK: is_enabled(flag)
    SDK-->>App: Evaluate using snapshot
```

A failed read makes the SDK fail closed even if an older snapshot exists. Missing snapshots and missing flag keys also return false.

### 13. Reelwise demonstration

```mermaid
sequenceDiagram
    actor Viewer
    participant UI as Reelwise frontend
    participant API as Reelwise FastAPI
    participant SDK as Catalyst SDK
    participant C as Catalyst API
    participant Rank as Recommendation logic
    Viewer->>UI: Select viewer and plan
    UI->>API: GET /api/recommendations
    API->>SDK: refresh()
    SDK->>C: Conditional bootstrap
    C-->>SDK: 200 or 304
    API->>SDK: Evaluate three flags locally
    SDK-->>API: Decisions and reasons
    API->>Rank: Select personalized or trending titles
    Rank-->>API: Titles and optional shelf
    API-->>UI: Recommendations, autoplay and ledger
    UI-->>Viewer: Render results
```

`recommendation-engine` controls the main rail, `premium-shelf` targets paid plans, and `autoplay-previews` uses a sticky 50% rollout. Reelwise refreshes once per recommendation request.

With 1,000 SDK instances polling every 30 seconds, average refresh traffic is about 33 requests per second if evenly distributed. Synchronized polling can create bursts. Avoid claiming guaranteed sub-millisecond latency, zero downtime or instant global propagation without measurements.

### Source references

- [Backend evaluator](backend/app/services/evaluator.py) and [SDK hashing](packages/catalyst-python-sdk/src/catalyst_sdk/hashing.py)
- [SDK client](packages/catalyst-python-sdk/src/catalyst_sdk/client.py) and [transport](packages/catalyst-python-sdk/src/catalyst_sdk/transport.py)
- [Bootstrap](backend/app/api/v1/bootstrap.py), [snapshots](backend/app/services/snapshots.py) and [environment versions](backend/app/services/environments.py)
- [Flag routes](backend/app/api/v1/flags.py), [auth routes](backend/app/api/v1/auth.py) and [evaluation routes](backend/app/api/v1/evaluate.py)
- [Reelwise example](app-examples/video-recommendations/README.md)


## ETag refresh sequence

The sequence below follows an SDK from its first fetch through an unchanged
refresh and a flag update. The API checks the environment version before
loading the snapshot.

```mermaid
sequenceDiagram
    participant SDK as Python SDK
    participant API as Catalyst API
    participant DB as PostgreSQL
    participant Redis as Redis

    SDK->>API: GET /api/v1/bootstrap?project_id=12345&env=dev
    API->>DB: Read environment version = 42
    API->>Redis: Lookup snapshot
    Redis-->>API: Cached snapshot or miss
    opt Cache miss or stale version
        API->>DB: Load flags, states and rules
        API->>Redis: Store version 42 snapshot
    end
    API-->>SDK: 200 OK + ETag W/"12345:dev:42" + snapshot
    Note over SDK: Store snapshot and ETag in memory

    SDK->>API: GET /api/v1/bootstrap + If-None-Match: W/"12345:dev:42"
    API->>DB: Read environment version = 42
    API-->>SDK: 304 Not Modified, no body
    Note over SDK: Keep existing snapshot

    Note over DB: Flag updated, version becomes 43
    SDK->>API: GET /api/v1/bootstrap + If-None-Match: W/"12345:dev:42"
    API->>DB: Read environment version = 43
    API->>Redis: Lookup current snapshot
    Redis-->>API: Version 43 snapshot or miss
    opt Cache miss or stale version
        API->>DB: Load flags, states and rules
        API->>Redis: Store version 43 snapshot
    end
    API-->>SDK: 200 OK + ETag W/"12345:dev:43" + snapshot
    Note over SDK: Replace in-memory snapshot
```

## Data Model

```mermaid
erDiagram
    USER ||--o{ ORGANIZATION : owns
    ORGANIZATION ||--o{ PROJECT : contains
    PROJECT ||--o{ ENVIRONMENT : contains
    PROJECT ||--o{ FLAG : contains
    PROJECT ||--o{ API_KEY : issues
    FLAG ||--o{ FLAG_ENV_STATE : has
    FLAG ||--o{ TARGETING_RULE : has
    PROJECT ||--o{ AUDIT_LOG : records
```

## Usage Example

```python
from catalyst_sdk import CatalystClient

# 1. Initialize with in-memory local evaluation mode
client = CatalystClient(
    sdk_key="cp_prod_a1b2c3d4e5f6g7h8i9j0k1",
    project_id="7c9e6679-7425-40de-944b-e07fc1f90ae7",
    env="prod",
    refresh_on_evaluate=False,  # Evaluates from memory only
)

# 2. Start background auto-refresh daemon once at boot
client.refresh()  # Load the initial snapshot explicitly
client.start_auto_refresh(interval=30.0)

# 3. Inside your request handlers (pure in-memory, 0 network I/O):
if client.is_enabled("new-checkout", user_id=current_user.id, attributes={"plan": "pro"}):
    # Render new checkout
    ...
```
