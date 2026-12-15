class SlidingWindowCounter {
    #maxRequests;
    #windowDuration;
    #users;

    constructor(maxRequests, windowDuration) {
        if (!Number.isInteger(maxRequests) || maxRequests <= 0) {
            throw new TypeError("maxRequests must be a positive integer");
        }

        if (!Number.isFinite(windowDuration) || windowDuration <= 0) {
            throw new TypeError("windowDuration must be a positive number");
        }

        this.#maxRequests = maxRequests;
        this.#windowDuration = windowDuration;
        this.#users = new Map();
    }

    processRequest(userId) {
        const now = Date.now();

        if (!this.#users.has(userId)) {
            this.#users.set(userId, {
                previousCount: 0,
                currentCount: 0,
                windowStart: Math.floor(now / this.#windowDuration) * this.#windowDuration
            });
        }

        const user = this.#users.get(userId);
        const elapsedWindows = Math.floor((now - user.windowStart) / this.#windowDuration);

        if (elapsedWindows >= 2) {
            user.previousCount = 0;
            user.currentCount = 0;
            user.windowStart = Math.floor(now / this.#windowDuration) * this.#windowDuration;
        } else if (elapsedWindows === 1) {
            user.previousCount = user.currentCount;
            user.currentCount = 0;
            user.windowStart += this.#windowDuration;
        }

        const elapsedInWindow = now - user.windowStart;
        const previousWeight = 1 - (elapsedInWindow / this.#windowDuration);
        const estimatedCount = user.currentCount + (user.previousCount * previousWeight);
        const allowed = estimatedCount < this.#maxRequests;

        if (allowed) {
            user.currentCount += 1;
        }

        const remaining = Math.max(
            0,
            Math.floor(this.#maxRequests - (allowed ? estimatedCount + 1 : estimatedCount))
        );

        return {
            allowed,
            limit: this.#maxRequests,
            remaining,
            retryAfterMs: allowed
                ? 0
                : Math.max(0, user.windowStart + this.#windowDuration - now)
        };
    }

    allowRequest(userId) {
        return this.processRequest(userId).allowed;
    }
}

module.exports = SlidingWindowCounter;
