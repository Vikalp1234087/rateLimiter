class TokenBucket {
    constructor(capacity, refillRateOrInterval, refillInterval) {
        if (!Number.isInteger(capacity) || capacity <= 0) {
            throw new TypeError('capacity must be a positive integer');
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
            throw new TypeError('refillRate must be a positive integer');
        }

        if (!Number.isFinite(interval) || interval <= 0) {
            throw new TypeError('refillInterval must be a positive number');
        }

        this.capacity = capacity;
        this.refillRate = refillRate;
        this.refillInterval = interval;
        this.users = new Map();
    }

    allowRequest(userId) {
        const now = Date.now();

        if (!this.users.has(userId)) {
            this.users.set(userId, {
                tokens: this.capacity,
                lastRefillTime: now
            });
        }

        const bucket = this.users.get(userId);
        const elapsed = now - bucket.lastRefillTime;

        if (elapsed >= this.refillInterval) {
            const refillPeriods = Math.floor(elapsed / this.refillInterval);
            const refillAmount = refillPeriods * this.refillRate;

            bucket.tokens = Math.min(
                this.capacity,
                bucket.tokens + refillAmount
            );
            bucket.lastRefillTime += refillPeriods * this.refillInterval;
        }

        if (bucket.tokens < 1) {
            return false;
        }

        bucket.tokens -= 1;
        return true;
    }
}

module.exports = TokenBucket;
