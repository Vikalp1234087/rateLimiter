const TokenBucket = require("../algorithms/token-bucket");
    const FixedWindowCounter = require("../algorithms/fixed-window");
    const SlidingWindowLog = require("../algorithms/sliding-window");
    const SlidingWindowCounter = require("../algorithms/sliding-window-counter");
    const RedisStorage = require("../storage/redis-storage");

    function createRateLimiter(config) {
        const storage = config.storage || new RedisStorage();

        switch (config.algorithm) {

            case "token-bucket":
                return new TokenBucket(
                    config.capacity,
                    config.refillRate,
                    config.refillInterval,
                    storage
                );

            case "fixed-window":
                return new FixedWindowCounter(
                    config.maxRequests,
                    config.windowDuration,
                    storage
                );

            case "sliding-window-log":
                return new SlidingWindowLog(
                    config.maxRequests,
                    config.windowDuration,
                    storage
                );

            case "sliding-window-counter":
                return new SlidingWindowCounter(
                    config.maxRequests,
                    config.windowDuration,
                    storage
                );

            default:
                throw new Error("Invalid rate limiting algorithm");
        }
    }

    module.exports = createRateLimiter;
