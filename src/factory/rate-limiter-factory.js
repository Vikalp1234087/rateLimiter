
    const TokenBucket = require("../algorithms/token-bucket");
    const FixedWindowCounter = require("../algorithms/fixed-window");
    const SlidingWindowLog = require("../algorithms/sliding-window");
    const SlidingWindowCounter = require("../algorithms/sliding-window-counter");

    function createRateLimiter(config) {

        switch (config.algorithm) {

            case "token-bucket":
                return new TokenBucket(
                    config.capacity,
                    config.refillRate,
                    config.refillInterval
                );

            case "fixed-window":
                return new FixedWindowCounter(
                    config.maxRequests,
                    config.windowDuration
                );

            case "sliding-window-log":
                return new SlidingWindowLog(
                    config.maxRequests,
                    config.windowDuration
                );

            case "sliding-window-counter":
                return new SlidingWindowCounter(
                    config.maxRequests,
                    config.windowDuration
                );

            default:
                throw new Error("Invalid rate limiting algorithm");
        }
    }

    module.exports = createRateLimiter;
