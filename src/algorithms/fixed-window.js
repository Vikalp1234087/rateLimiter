class FixedWindowCounter {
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
        const key = `ratelimit:fixed-window:${identifierKey}`;

        return this.#storage.update(key, storedState => {
            const now = Date.now();
            let state = storedState
                ? { ...storedState }
                : { count: 0, windowStart: now };

            if (now - state.windowStart >= this.#windowDuration) {
                state = { count: 0, windowStart: now };
            }

            const allowed = state.count < this.#maxRequests;

            if (allowed) {
                state.count += 1;
            }

            return {
                state,
                result: {
                    allowed,
                    limit: this.#maxRequests,
                    remaining: Math.max(0, this.#maxRequests - state.count),
                    retryAfterMs: allowed
                        ? 0
                        : Math.max(0, state.windowStart + this.#windowDuration - now)
                }
            };
        }, this.#windowDuration);
    }

    async allowRequest(identifierKey) {
        const result = await this.processRequest(identifierKey);
        return result.allowed;
    }
}

module.exports = FixedWindowCounter;