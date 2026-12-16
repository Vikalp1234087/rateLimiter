class SlidingWindowLog {
    #maxRequests;
    #windowDuration;
    #storage;

    constructor(maxRequests, windowDuration, storage) {
        if (!Number.isInteger(maxRequests) || maxRequests <= 0) {
            throw new TypeError("maxRequests must be a positive integer");
        }

        if (!Number.isFinite(windowDuration) || windowDuration <= 0) {
            throw new TypeError("windowDuration must be a positive number");
        }

        this.#maxRequests = maxRequests;
        this.#windowDuration = windowDuration;

        if (
            !storage ||
            typeof storage.get !== "function" ||
            typeof storage.set !== "function" ||
            typeof storage.update !== "function"
        ) {
            throw new TypeError("Storage must implement get(), set() and update()");
        }

        this.#storage = storage;
    }

    async processRequest(identifierKey) {
        const key = `ratelimit:sliding-window-log:${identifierKey}`;

        return this.#storage.update(key, storedRequests => {
            const now = Date.now();
            const cutoff = now - this.#windowDuration;
            const validRequests = (storedRequests?.requests || [])
                .filter(timestamp => timestamp > cutoff);

            const allowed = validRequests.length < this.#maxRequests;

            if (allowed) {
                validRequests.push(now);
            }

            const retryAfterMs = allowed
                ? 0
                : validRequests.length > 0
                    ? Math.max(0, validRequests[0] + this.#windowDuration - now)
                    : this.#windowDuration;

            return {
                state: { requests: validRequests },
                result: {
                    allowed,
                    limit: this.#maxRequests,
                    remaining: Math.max(0, this.#maxRequests - validRequests.length),
                    retryAfterMs
                }
            };
        }, this.#windowDuration);
    }

    async allowRequest(identifierKey) {
        const result = await this.processRequest(identifierKey);
        return result.allowed;
    }
}

module.exports = SlidingWindowLog;
