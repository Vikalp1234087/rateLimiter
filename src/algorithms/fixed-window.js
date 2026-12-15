class FixedWindowCounter {
    #maxRequests;
    #windowDuration;
    #users;

    constructor(maxRequests, windowDuration) {
        this.#maxRequests = maxRequests;
        this.#windowDuration = windowDuration;
        this.#users = new Map();
    }

    processRequest(userId) {
        const now = Date.now();

        if (!this.#users.has(userId)) {
            this.#users.set(userId, {
                count: 0,
                windowStart: now
            });
        }

        const user = this.#users.get(userId);

        if (now - user.windowStart >= this.#windowDuration) {
            user.count = 0;
            user.windowStart = now;
        }

        const allowed = user.count < this.#maxRequests;

        if (allowed) {
            user.count += 1;
        }

        return {
            allowed,
            limit: this.#maxRequests,
            remaining: Math.max(0, this.#maxRequests - user.count),
            retryAfterMs: allowed
                ? 0
                : Math.max(0, user.windowStart + this.#windowDuration - now)
        };
    }

    allowRequest(userId) {
        return this.processRequest(userId).allowed;
    }
}

module.exports = FixedWindowCounter;