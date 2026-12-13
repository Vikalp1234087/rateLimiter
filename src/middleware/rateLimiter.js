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
        return res.status(429).json({
            error: "Too Many Requests",
            message: "Rate limit exceeded"
        });
    }

    next();
}

module.exports = { rateLimiter, RATE_LIMIT_CONFIG };
