
const redisClient = require("../src/config/redis");

beforeAll(async () => {
    await redisClient.connect();
});

afterAll(async () => {
    if (redisClient.isOpen) {
        await redisClient.quit();
    }
});

describe("Redis connection tests", () => {

    test("should connect to Redis successfully", () => {
        expect(redisClient.isReady).toBe(true);
    });

    test("should store and retrieve a value", async () => {
        await redisClient.set("test:name", "Vikalp");

        const value = await redisClient.get("test:name");

        expect(value).toBe("Vikalp");
    });

    test("should delete a stored key", async () => {
        await redisClient.set("test:delete", "temporary");

        const result = await redisClient.del("test:delete");

        expect(result).toBe(1);

        const value = await redisClient.get("test:delete");

        expect(value).toBeNull();
    });

});
