const createRateLimiter = require("../factory/rate-limiter-factory");
const {
    resolveIdentifier,
    getIpAddress,
    getAuthenticatedUserId,
    getApiKey,
    hashIdentifier,
    buildIdentifierKey
} = require("../utils/identifier-resolver");

require("dotenv").config();
const RATE_LIMIT_CONFIG = {
    algorithm: "token-bucket",
    capacity: 2,
    refillRate: 1,
    refillInterval: 5000,
    maxRequests: 2,
    windowDuration: 5000,
    failureMode: process.env.RATE_LIMIT_FAILURE_MODE || "closed"
};

function getIpKey(req) {
    return `ip:${getIpAddress(req)}`;
}

function resolveIpIdentifier(req) {
    return {
        type: "ip",
        value: getIpAddress(req)
    };
}

function resolveUserIdentifier(req) {
    const userId = getAuthenticatedUserId(req);

    return userId
        ? { type: "user", value: String(userId) }
        : resolveIpIdentifier(req);
}

function resolveApiKeyIdentifier(req) {
    const apiKey = getApiKey(req);

    return apiKey
        ? { type: "api-key", value: apiKey }
        : resolveIpIdentifier(req);
}

function getUserKey(req) {
    const userId = getAuthenticatedUserId(req);
    return userId ? `user:${userId}` : getIpKey(req);
}

function getApiKeyKey(req) {
    const apiKey = getApiKey(req);

    return apiKey
        ? `api-key:${hashIdentifier(apiKey)}`
        : getIpKey(req);
}

function createRateLimiterMiddleware(
    config = RATE_LIMIT_CONFIG,
    keyGenerator,
    identifierResolver = resolveIdentifier
) {
    const failureMode = config.failureMode ?? "closed";

    if (!["open", "closed"].includes(failureMode)) {
        throw new TypeError('failureMode must be either "open" or "closed"');
    }

    const limiter = createRateLimiter(config);

    return {
        limiter,
        async rateLimiter(req, res, next) {
            let identifier;
            let key;
            let result;

            try {
                identifier = identifierResolver(req);
                key = keyGenerator
                    ? keyGenerator(req)
                    : buildIdentifierKey(identifier);
                result = await limiter.processRequest(key);
            } catch (error) {
                if (failureMode === "open") {
                    console.error("Rate limiter failed. Allowing request:", error);
                    return next();
                }
                return next(error);
            }

            req.rateLimiter = {
                algorithm: config.algorithm,
                key,
                identifierType: identifier.type,
                identifierValue: identifier.type === "api-key"
                    ? hashIdentifier(identifier.value)
                    : identifier.value,
                allowed: result.allowed,
                limit: result.limit,
                remaining: result.remaining,
                retryAfterMs: result.retryAfterMs
            };

            req.rateLimiters = req.rateLimiters || {};
            req.rateLimiters[identifier.type] = req.rateLimiter;

            res.set("X-RateLimit-Limit", String(result.limit));
            res.set("X-RateLimit-Remaining", String(result.remaining));

            if (!result.allowed) {
                const retryAfterSeconds = Math.max(
                    1,
                    Math.ceil(result.retryAfterMs / 1000)
                );

                res.set("Retry-After", String(retryAfterSeconds));

                return res.status(429).json({
                    error: "Too Many Requests",
                    message: "Rate limit exceeded",
                    retryAfterSeconds
                });
            }

            next();
        }
    };
}

const ipMiddleware = createRateLimiterMiddleware(
    RATE_LIMIT_CONFIG,
    getIpKey,
    resolveIpIdentifier
);
const userMiddleware = createRateLimiterMiddleware(
    RATE_LIMIT_CONFIG,
    getUserKey,
    resolveUserIdentifier
);
const apiKeyMiddleware = createRateLimiterMiddleware(
    RATE_LIMIT_CONFIG,
    getApiKeyKey,
    resolveApiKeyIdentifier
);
const combinedMiddleware = createRateLimiterMiddleware(RATE_LIMIT_CONFIG);

function combinedRateLimiter(req, res, next) {
    return combinedMiddleware.rateLimiter(req, res, next);
}

const defaultMiddleware = combinedMiddleware;

module.exports = {
    createRateLimiterMiddleware,
    getIpKey,
    getUserKey,
    getApiKeyKey,
    ipRateLimiter: ipMiddleware.rateLimiter,
    userRateLimiter: userMiddleware.rateLimiter,
    apiKeyRateLimiter: apiKeyMiddleware.rateLimiter,
    combinedRateLimiter,

    // Default middleware uses authenticated user, API key, then IP priority.
    rateLimiter: defaultMiddleware.rateLimiter,
    RATE_LIMIT_CONFIG,
    limiter: defaultMiddleware.limiter,
    ipLimiter: ipMiddleware.limiter,
    userLimiter: userMiddleware.limiter,
    apiKeyLimiter: apiKeyMiddleware.limiter
};
