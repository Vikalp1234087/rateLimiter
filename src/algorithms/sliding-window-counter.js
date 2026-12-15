class SlidingWindowCounter {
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

        if (!storage || typeof storage.get !== "function" || typeof storage.set !== "function") {
            throw new TypeError("Storage must implement get() and set()");
        }

        this.#maxRequests = maxRequests;
        this.#windowDuration = windowDuration;
        this.#storage = storage;
    }

    async processRequest(identifierKey) {
        const now = Date.now();
        const key = `ratelimit:sliding-window-counter:${identifierKey}`;
        let state = await this.#storage.get(key);

        if (!state) {
            state = {
                previousCount: 0,
                currentCount: 0,
                windowStart: Math.floor(now / this.#windowDuration) * this.#windowDuration
            };
        }

        const elapsedWindows = Math.floor((now - state.windowStart) / this.#windowDuration);

        if (elapsedWindows >= 2) {
            state = {
                previousCount: 0,
                currentCount: 0,
                windowStart: Math.floor(now / this.#windowDuration) * this.#windowDuration
            };
        } else if (elapsedWindows === 1) {
            state.previousCount = state.currentCount;
            state.currentCount = 0;
            state.windowStart += this.#windowDuration;
        }

        const elapsedInWindow = now - state.windowStart;
        const previousWeight = 1 - (elapsedInWindow / this.#windowDuration);
        const estimatedCount = state.currentCount + (state.previousCount * previousWeight);
        const allowed = estimatedCount < this.#maxRequests;

        if (allowed) {
            state.currentCount += 1;
        }

        await this.#storage.set(key, state);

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
                : Math.max(0, state.windowStart + this.#windowDuration - now)
        };
    }

    async allowRequest(identifierKey) {
        const result = await this.processRequest(identifierKey);
        return result.allowed;
    }
}

module.exports = SlidingWindowCounter;
