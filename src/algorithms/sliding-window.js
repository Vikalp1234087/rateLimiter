
class SlidingWindowLog {
    constructor(maxRequests, windowDuration) {
        this.maxRequests = maxRequests;
        this.windowDuration = windowDuration;
        this.users = new Map();
    }

    allowRequest(userId) {
        const currTime = Date.now();

        // 1. Check whether user exists
        if (!this.users.has(userId)) {
            this.users.set(userId, [currTime]);
            return true;
        }

        // 2. Get user's request timestamps
        const requests = this.users.get(userId);

        // 3. Calculate cutoff timestamp
        const cutoff = currTime - this.windowDuration;

        // 4. Remove expired timestamps
        const validRequests = requests.filter(
            timestamp => timestamp > cutoff
        );

        // 5. Check request limit
        if (validRequests.length >= this.maxRequests) {
            this.users.set(userId, validRequests);
            return false;
        }

        // 6. Record the current request
        validRequests.push(currTime);

        this.users.set(userId, validRequests);

        return true;
    }
}

module.exports = SlidingWindowLog;
