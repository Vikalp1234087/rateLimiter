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

        if (
            !storage ||
            typeof storage.get !== "function" ||
            typeof storage.set !== "function" ||
            typeof storage.update !== "function"
        ) {
            throw new TypeError("Storage must implement get(), set() and update()");
        }

        this.#maxRequests = maxRequests;
        this.#windowDuration = windowDuration;
        this.#storage = storage;
    }

    async processRequest(identifierKey) {
        const key = `ratelimit:sliding-window-counter:${identifierKey}`;

        return this.#storage.update(key, storedState => {
            const now = Date.now();
            const currentWindowStart = Math.floor(now / this.#windowDuration) * this.#windowDuration;
            let state = storedState
                ? { ...storedState }
                : { previousCount: 0, currentCount: 0, windowStart: currentWindowStart };

            const elapsedWindows = Math.floor((now - state.windowStart) / this.#windowDuration);

            if (elapsedWindows >= 2) {
                state = { previousCount: 0, currentCount: 0, windowStart: currentWindowStart };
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

            const remaining = Math.max(
                0,
                Math.floor(this.#maxRequests - (allowed ? estimatedCount + 1 : estimatedCount))
            );

            return {
                state,
                result: {
                    allowed,
                    limit: this.#maxRequests,
                    remaining,
                    retryAfterMs: allowed
                        ? 0
                        : Math.max(0, state.windowStart + this.#windowDuration - now)
                }
            };
        }, 2 * this.#windowDuration);
    }

    async allowRequest(identifierKey) {
        const result = await this.processRequest(identifierKey);
        return result.allowed;
    }
}

module.exports = SlidingWindowCounter;
