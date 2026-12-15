# rateLimiter

Express middleware for rate limiting HTTP requests, backed by Redis (or memory in tests). It supports four algorithms and picks a limit key per client: authenticated user, then API key, then IP address.

## Quick start

Requires Node.js and a Redis server on `localhost:6379`.

```bash
docker run -d --name redis -p 127.0.0.1:6379:6379 redis:7   # start Redis (localhost only)
npm install
npm start                                          # http://localhost:3000
npm test                                           # Jest; Redis tests need Redis running
```

Try it. The default limit is 2 requests, refilling 1 token every 5 s:

```bash
for i in 1 2 3; do curl -i -s localhost:3000/api/protected | head -1; done
# HTTP/1.1 200 OK
# HTTP/1.1 200 OK
# HTTP/1.1 429 Too Many Requests
```

| Endpoint | Rate limited | Description |
|---|---|---|
| `GET /` | no | Health check |
| `GET /api/public` | no | Example of a public route |
| `GET /api/protected` | yes (`combinedRateLimiter`) | Example of a protected route |
| `GET /api/status` | no | Returns the active `RATE_LIMIT_CONFIG` |

## Project layout

```
src/
  server.js                      # starts the HTTP server (PORT, default 3000)
  app.js                         # Express app and routes
  middleware/rateLimiter.js      # Express middleware, default config, prebuilt limiters
  factory/rate-limiter-factory.js# config -> algorithm instance (+ storage)
  algorithms/                    # token-bucket, fixed-window, sliding-window(-log), sliding-window-counter
  storage/                       # RedisStorage (default), MemoryStorage (tests)
  utils/identifier-resolver.js   # who is the client? user -> API key -> IP
  config/redis.js                # shared node-redis client
tests/                           # Jest + Supertest
```

## Architecture

```mermaid
flowchart LR
    C[Client] --> R[Express route]
    R --> M[rateLimiter middleware]
    M --> I[identifier-resolver<br/>user / api-key / ip]
    M --> A[Algorithm.processRequest]
    A -->|"update(key, updater, ttl)"| S{Storage}
    S --> RS[RedisStorage<br/>compare-and-set Lua]
    S --> MS[MemoryStorage]
    RS --> RD[(Redis)]
    M -->|allowed| N["next() → handler"]
    M -->|denied| D[429 + Retry-After]
    M -->|storage error| E["next(err) → 500"]
```

The code has three layers, and each depends only on the layer below it:

1. **Middleware** (`createRateLimiterMiddleware(config, keyGenerator)`) works out the client key, asks the limiter for a decision, and writes the HTTP response.
2. **Algorithms** are pure decision logic. Each one has `processRequest(identifierKey)` and `allowRequest(identifierKey)` and stores its state through the storage interface.
3. **Storage** persists the state of each key. It must implement `get`, `set`, `update` and `delete`.

### Request flow

1. `resolveIdentifier(req)` picks the client identity in priority order:
   - **user**: `req.user.id` / `req.user.userId` / `req.authenticatedUserId` / `req.auth.userId|id` (skipped if `req.isAuthenticated()` returns false)
   - **api-key**: `X-API-Key` header, or `Authorization: ApiKey <key>`
   - **ip**: `req.ip`, then `X-Forwarded-For`, then the socket address
2. The key generator builds a key such as `user:123`, `ip:1.2.3.4` or `api-key:<sha256>`. Raw API keys are hashed and never stored.
3. The algorithm stores state under `ratelimit:<algorithm>:<key>`.
4. The middleware sets `X-RateLimit-Limit` and `X-RateLimit-Remaining`, and attaches `req.rateLimiter` (decision details) and `req.rateLimiters[type]`.
5. If the request is denied, the response is `429` with `Retry-After` (seconds, at least 1) and the body `{ error, message, retryAfterSeconds }`.
6. If storage fails (for example, Redis is down), the error goes to `next(err)` and Express returns `500`.

### Atomic state updates

Requests can overlap, so the state of each key changes through one atomic step:

```js
storage.update(key, current => ({ state: next, result: decision }), ttlMs)
```

- **RedisStorage** reads the value, runs the updater, then writes through a Lua compare-and-set script. The write only happens if the value has not changed since it was read. If it has, the step retries, up to 100 times, then throws.
- **MemoryStorage** runs the read-modify-write synchronously, so nothing can interleave.

This stops two concurrent requests from both spending the last token.

### Algorithms

Select one with `config.algorithm`:

| `algorithm` | Config | State per key | How it works | TTL |
|---|---|---|---|---|
| `token-bucket` (default) | `capacity`, `refillRate`, `refillInterval` | `{ tokens, lastRefillTime }` | Each request costs 1 token. `refillRate` tokens are added every `refillInterval` ms, up to `capacity`. Refill times are aligned to multiples of `refillInterval`. | `ceil(capacity/refillRate) * refillInterval` |
| `fixed-window` | `maxRequests`, `windowDuration` | `{ count, windowStart }` | Counts requests in a window that starts at the first request and resets after `windowDuration`. | `windowDuration` |
| `sliding-window-log` | `maxRequests`, `windowDuration` | `{ requests: [timestamps] }` | Keeps the timestamps from the last `windowDuration` ms. Exact, but memory grows with the limit. | `windowDuration` |
| `sliding-window-counter` | `maxRequests`, `windowDuration` | `{ previousCount, currentCount, windowStart }` | Estimates the count as `current + previous × (fraction of the previous window still in range)`. | `2 × windowDuration` |

Each TTL is the longest time the state can still affect a decision. After that, an expired key behaves the same as a new one, so Redis drops inactive clients without changing any results.

## Usage

```js
const { createRateLimiterMiddleware } = require("./src/middleware/rateLimiter");

const { rateLimiter } = createRateLimiterMiddleware(
    { algorithm: "sliding-window-counter", maxRequests: 100, windowDuration: 60_000 },
    req => `user:${req.user.id}`          // optional custom key generator
);

app.get("/api/expensive", rateLimiter, handler);
```

Pass `storage: new MemoryStorage()` in the config to run without Redis (tests).

Prebuilt middleware exported from `src/middleware/rateLimiter.js`, all using `RATE_LIMIT_CONFIG`:

| Export | Key |
|---|---|
| `combinedRateLimiter` / `rateLimiter` | user → API key → IP |
| `userRateLimiter` | user, falling back to IP |
| `apiKeyRateLimiter` | API key, falling back to IP |
| `ipRateLimiter` | IP only |

## Testing

`npm test` runs all Jest suites:

| Suite | Covers |
|---|---|
| `token-bucket.test.js` | Refills, capacity, concurrency, refill schedule after expiry (MemoryStorage) |
| `middleware.test.js` | 429s, headers, per-user and per-API-key isolation, identity priority, storage errors → 500 |
| `identifier-resolver.test.js` | Identity extraction and API key hashing |
| `redis-storage.test.js` | RedisStorage get/set/TTL, atomic `update`, concurrency and TTL for all algorithms (**needs Redis**) |
| `test-redis.test.js` | Redis connectivity (**needs Redis**) |

## What to work on next

**Correctness and security**
- **Fake API keys bypass the IP limit.** Any non-empty `X-API-Key` gets its own bucket, and keys are not validated. A client can send a new random key with each request and never be limited. Validate keys before using them as the identity, or apply an IP limit as well.
- **IP detection behind a proxy.** `app.js` does not set `trust proxy`, so behind a load balancer `req.ip` is the proxy's address and every client shares one bucket. Configure `app.set("trust proxy", ...)` for the deployment.
- **Prebuilt limiters share Redis keys.** `ipRateLimiter`, `combinedRateLimiter` and the others use the same `ratelimit:<algorithm>:<key>` prefix and the same config. Using two of them on the same request spends the same bucket twice. Add a per-limiter name or prefix to the key.
- **Input validation.** `FixedWindowCounter` and `SlidingWindowLog` don't validate `maxRequests` or `windowDuration` (the other two algorithms do).

**Configuration and operations**
- **Hard-coded settings.** The Redis URL (`src/config/redis.js`) and `RATE_LIMIT_CONFIG` are fixed in code. Read them from environment variables (`.env` is already in `.gitignore`).
- **Fail-open option.** A Redis outage currently returns 500 on every protected route. Make it configurable whether to allow requests when storage fails.
- **Lifecycle.** Redis connects lazily on the first request, and the client is never closed. Add a startup connection check and graceful shutdown in `server.js`.
- **`/api/status`** exposes the limiter config without authentication. Confirm that is intended.

**Performance and scalability**
- **One round trip per decision.** Compare-and-set uses at least 2 round trips (GET + EVAL) and retries when the same key is busy. Running each algorithm as its own Lua script would take 1 round trip with no retries.
- **Sliding-window log in a sorted set.** The log is stored as a JSON array and rewritten on every request. A Redis sorted set (`ZADD` / `ZREMRANGEBYSCORE` / `ZCARD`) scales better for large limits.
- **MemoryStorage never evicts.** It ignores TTL, so it grows forever if used outside tests.

**Developer experience**
- **CI.** Add a GitHub Actions workflow with a Redis service so PRs run `npm test`.
- **Linting and formatting.** Add ESLint and Prettier; indentation is currently inconsistent between files.
- **Response headers.** Add `X-RateLimit-Reset` (or the IETF `RateLimit` headers).
- **Per-route limits.** Allow a different config per route or user tier instead of one global `RATE_LIMIT_CONFIG`.
