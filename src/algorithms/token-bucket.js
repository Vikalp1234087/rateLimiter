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

        if (!storage || typeof storage.get !== "function" || typeof storage.set !== "function") {
            throw new TypeError("Storage must implement get() and set()");
        }

        this.#capacity = capacity;
        this.#refillRate = refillRate;
        this.#refillInterval = interval;
        this.#storage = storage;
    }

    async processRequest(identifierKey) {
        const now = Date.now();
        const key = `ratelimit:token-bucket:${identifierKey}`;
        let bucket = await this.#storage.get(key);

        if (!bucket) {
            bucket = {
                tokens: this.#capacity,
                lastRefillTime: now
            };
        }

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

        await this.#storage.set(key, bucket);

        const elapsedSinceRefill = now - bucket.lastRefillTime;
        const retryAfterMs = allowed
            ? 0
            : Math.max(0, this.#refillInterval - elapsedSinceRefill);

        return {
            allowed,
            limit: this.#capacity,
            remaining: bucket.tokens,
            retryAfterMs
        };
    }

    async allowRequest(identifierKey) {
        const result = await this.processRequest(identifierKey);
        return result.allowed;
    }
}

module.exports = TokenBucket;
