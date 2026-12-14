class SlidingWindowLog {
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
            this.#users.set(userId, []);
        }

        const requests = this.#users.get(userId);
        const cutoff = now - this.#windowDuration;
        const validRequests = requests.filter(timestamp => timestamp > cutoff);

        const allowed = validRequests.length < this.#maxRequests;

        if (allowed) {
            validRequests.push(now);
        }

        this.#users.set(userId, validRequests);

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

    allowRequest(userId) {
        return this.processRequest(userId).allowed;
    }
}

module.exports = SlidingWindowLog;
