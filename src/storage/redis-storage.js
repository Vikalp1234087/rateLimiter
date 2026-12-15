    const redisClient = require("../config/redis");

    const COMPARE_AND_SET_SCRIPT = `
        local current = redis.call("GET", KEYS[1])
        local expectedMissing = ARGV[1] == "1"

        if (expectedMissing and current ~= false) or (not expectedMissing and current ~= ARGV[2]) then
            return 0
        end

        local ttl = tonumber(ARGV[4])

        if ttl and ttl > 0 then
            redis.call("SET", KEYS[1], ARGV[3], "PX", ttl)
        else
            redis.call("SET", KEYS[1], ARGV[3])
        end

        return 1
    `;

    const MAX_UPDATE_ATTEMPTS = 100;

    class RedisStorage {
        async ensureConnected() {
            if (!redisClient.isOpen) {
                await redisClient.connect();
            }
        }

        async get(key) {
            await this.ensureConnected();
            const value = await redisClient.get(key);

            if (value === null) {
                return null;
            }

            return JSON.parse(value);
        }

        async set(key, value, ttlMilliseconds) {
            await this.ensureConnected();

            if (Number.isFinite(ttlMilliseconds) && ttlMilliseconds > 0) {
                await redisClient.set(key, JSON.stringify(value), {
                    PX: ttlMilliseconds
                });
                return;
            }

            await redisClient.set(key, JSON.stringify(value));
        }

        // Atomically applies updater(currentState) -> { state, result } using
        // optimistic compare-and-set, retrying when another writer wins the race.
        async update(key, updater, ttlMilliseconds) {
            await this.ensureConnected();

            const ttl = Number.isFinite(ttlMilliseconds) && ttlMilliseconds > 0
                ? String(Math.ceil(ttlMilliseconds))
                : "0";

            for (let attempt = 0; attempt < MAX_UPDATE_ATTEMPTS; attempt++) {
                const raw = await redisClient.get(key);
                const current = raw === null ? null : JSON.parse(raw);
                const { state, result } = updater(current);

                const written = await redisClient.eval(COMPARE_AND_SET_SCRIPT, {
                    keys: [key],
                    arguments: [
                        raw === null ? "1" : "0",
                        raw ?? "",
                        JSON.stringify(state),
                        ttl
                    ]
                });

                if (written === 1) {
                    return result;
                }
            }

            throw new Error(`Failed to update "${key}" after ${MAX_UPDATE_ATTEMPTS} attempts due to contention`);
        }

        async delete(key) {
            await this.ensureConnected();
            await redisClient.del(key);
        }
    }

    module.exports = RedisStorage;
