    const redisClient = require("../config/redis");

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

        async delete(key) {
            await this.ensureConnected();
            await redisClient.del(key);
        }
    }

    module.exports = RedisStorage;
