class SlidingWindowLog {
    #maxRequests;
    #windowDuration;
    #storage;

    constructor(maxRequests, windowDuration, storage) {
        this.#maxRequests = maxRequests;
        this.#windowDuration = windowDuration;

        if (!storage || typeof storage.get !== "function" || typeof storage.set !== "function") {
            throw new TypeError("Storage must implement get() and set()");
        }

        this.#storage = storage;
    }

    async processRequest(identifierKey) {
        const now = Date.now();
        const key = `ratelimit:sliding-window-log:${identifierKey}`;
        const storedRequests = await this.#storage.get(key);
        const cutoff = now - this.#windowDuration;
        const validRequests = (storedRequests?.requests || [])
            .filter(timestamp => timestamp > cutoff);

        const allowed = validRequests.length < this.#maxRequests;

        if (allowed) {
            validRequests.push(now);
        }

        await this.#storage.set(key, { requests: validRequests });

        const retryAfterMs = allowed
            ? 0
            : validRequests.length > 0
                ? Math.max(0, validRequests[0] + this.#windowDuration - now)
                : this.#windowDuration;

        return {
            allowed,
            limit: this.#maxRequests,
            remaining: Math.max(0, this.#maxRequests - validRequests.length),
            retryAfterMs
        };
    }

    async allowRequest(identifierKey) {
        const result = await this.processRequest(identifierKey);
        return result.allowed;
    }
}

module.exports = SlidingWindowLog;
