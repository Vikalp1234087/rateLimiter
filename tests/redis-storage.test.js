
const RedisStorage = require("../src/storage/redis-storage");
const redisClient = require("../src/config/redis");

const storage = new RedisStorage();

beforeAll(async () => {
    if (!redisClient.isOpen) {
        await redisClient.connect();
    }
});

afterAll(async () => {
    if (redisClient.isOpen) {
        await redisClient.quit();
    }
});

describe("RedisStorage", () => {

    test("should store and retrieve an object", async () => {
        const bucket = {
            tokens: 5,
            lastRefillTime: 1000
        };

        await storage.set("test:bucket:101", bucket);

        const result = await storage.get("test:bucket:101");

        expect(result).toEqual(bucket);
    });

    test("should return null for a missing key", async () => {
        const result = await storage.get("test:missing");

        expect(result).toBeNull();
    });

    test("should delete a stored key", async () => {
        await storage.set("test:delete", { count: 5 });

        await storage.delete("test:delete");

        const result = await storage.get("test:delete");

        expect(result).toBeNull();
    });

});


test("should expire a key after TTL", async () => {
    await storage.set("test:ttl", { count: 5 }, 1000);

    const beforeExpiry = await storage.get("test:ttl");

    expect(beforeExpiry).toEqual({ count: 5 });

    await new Promise(resolve => setTimeout(resolve, 1200));

    const afterExpiry = await storage.get("test:ttl");

    expect(afterExpiry).toBeNull();
});

test("should not expire a key when TTL is not provided", async () => {
    await storage.set("test:no-ttl", { count: 10 });

    await new Promise(resolve => setTimeout(resolve, 1500));

    const result = await storage.get("test:no-ttl");

    expect(result).toEqual({ count: 10 });
});


test("should update TTL when overwriting an existing key", async () => {
    await storage.set("test:update-ttl", { count: 5 }, 1000);

    await new Promise(resolve => setTimeout(resolve, 600));

    await storage.set("test:update-ttl", { count: 10 }, 3000);

    await new Promise(resolve => setTimeout(resolve, 700));

    const result = await storage.get("test:update-ttl");

    expect(result).toEqual({ count: 10 });
});