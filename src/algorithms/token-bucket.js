class TokenBucket {
    #capacity;
    #refillRate;
    #refillInterval;
    #storage;

    constructor(capacity, refillRateOrInterval, refillInterval, storage) {
        if (!Number.isInteger(capacity) || capacity <= 0) {
            throw new TypeError("capacity must be a positive integer");
        }

        let refillRate;
        let interval;

        if (refillInterval === undefined) {
            refillRate = 1;
            interval = refillRateOrInterval;
        } else {
            refillRate = refillRateOrInterval;
            interval = refillInterval;
        }

        if (!Number.isInteger(refillRate) || refillRate <= 0) {
            throw new TypeError("refillRate must be a positive integer");
        }

        if (!Number.isFinite(interval) || interval <= 0) {
            throw new TypeError("refillInterval must be a positive number");
        }

        if (
            !storage ||
            typeof storage.get !== "function" ||
            typeof storage.set !== "function" ||
            typeof storage.update !== "function"
        ) {
            throw new TypeError("Storage must implement get(), set() and update()");
        }

        this.#capacity = capacity;
        this.#refillRate = refillRate;
        this.#refillInterval = interval;
        this.#storage = storage;
    }

    async processRequest(identifierKey) {
        const key = `ratelimit:token-bucket:${identifierKey}`;

        return this.#storage.update(key, storedBucket => {
            const now = Date.now();
            const bucket = storedBucket
                ? { ...storedBucket }
                : {
                    tokens: this.#capacity,
                    lastRefillTime: Math.floor(now / this.#refillInterval) * this.#refillInterval
                };

            const elapsed = now - bucket.lastRefillTime;

            if (elapsed >= this.#refillInterval) {
                const refillPeriods = Math.floor(elapsed / this.#refillInterval);

                bucket.tokens = Math.min(
                    this.#capacity,
                    bucket.tokens + (refillPeriods * this.#refillRate)
                );
                bucket.lastRefillTime += refillPeriods * this.#refillInterval;
            }

            const allowed = bucket.tokens >= 1;

            if (allowed) {
                bucket.tokens -= 1;
            }

            const elapsedSinceRefill = now - bucket.lastRefillTime;
            const retryAfterMs = allowed
                ? 0
                : Math.max(0, this.#refillInterval - elapsedSinceRefill);

            return {
                state: bucket,
                result: {
                    allowed,
                    limit: this.#capacity,
                    remaining: bucket.tokens,
                    retryAfterMs
                }
            };
        }, Math.ceil(this.#capacity / this.#refillRate) * this.#refillInterval);
    }

    async allowRequest(identifierKey) {
        const result = await this.processRequest(identifierKey);
        return result.allowed;
    }
}

module.exports = TokenBucket;
