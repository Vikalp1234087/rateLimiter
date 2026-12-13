const TokenBucket = require("../algorithms/token-bucket");

const RATE_LIMIT_CONFIG = {
    algorithm: "token-bucket",
    capacity: 5,
    refillRate: 1,
    refillInterval: 1000
};

const limiter = new TokenBucket(
    RATE_LIMIT_CONFIG.capacity,
    RATE_LIMIT_CONFIG.refillRate,
    RATE_LIMIT_CONFIG.refillInterval
);

function rateLimiter(req, res, next) {
    const allowed = limiter.allowRequest(req.ip);
    const bucket = limiter.users.get(req.ip);

    res.set("X-RateLimit-Limit", String(RATE_LIMIT_CONFIG.capacity));
    res.set(
        "X-RateLimit-Remaining",
        String(bucket ? bucket.tokens : RATE_LIMIT_CONFIG.capacity)
    );

    if (!allowed) {
        const retryAfterMs = bucket
            ? Math.max(
                0,
                RATE_LIMIT_CONFIG.refillInterval -
                    (Date.now() - bucket.lastRefillTime)
            )
            : RATE_LIMIT_CONFIG.refillInterval;
        const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));

        res.set("Retry-After", String(retryAfterSeconds));

        return res.status(429).json({
            error: "Too Many Requests",
            message: "Rate limit exceeded",
            retryAfterSeconds
        });
    }

    next();
}

module.exports = { rateLimiter, RATE_LIMIT_CONFIG };
