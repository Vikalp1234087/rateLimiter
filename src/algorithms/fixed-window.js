class FixedWindowCounter {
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
        const key = `ratelimit:fixed-window:${identifierKey}`;
        let state = await this.#storage.get(key);

        if (!state) {
            state = { count: 0, windowStart: now };
        }

        if (now - state.windowStart >= this.#windowDuration) {
            state = { count: 0, windowStart: now };
        }

        const allowed = state.count < this.#maxRequests;

        if (allowed) {
            state.count += 1;
        }

        await this.#storage.set(key, state);

        return {
            allowed,
            limit: this.#maxRequests,
            remaining: Math.max(0, this.#maxRequests - state.count),
            retryAfterMs: allowed
                ? 0
                : Math.max(0, state.windowStart + this.#windowDuration - now)
        };
    }

    async allowRequest(identifierKey) {
        const result = await this.processRequest(identifierKey);
        return result.allowed;
    }
}

module.exports = FixedWindowCounter;