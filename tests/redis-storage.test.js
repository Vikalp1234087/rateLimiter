
const RedisStorage = require("../src/storage/redis-storage");
const redisClient = require("../src/config/redis");
const TokenBucket = require("../src/algorithms/token-bucket");
const FixedWindowCounter = require("../src/algorithms/fixed-window");
const SlidingWindowLog = require("../src/algorithms/sliding-window");
const SlidingWindowCounter = require("../src/algorithms/sliding-window-counter");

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

describe("RedisStorage.update", () => {
    test("should apply concurrent updates without losing writes", async () => {
        const key = "test:update:counter";
        await storage.delete(key);

        await Promise.all(
            Array.from({ length: 25 }, () =>
                storage.update(key, current => {
                    const count = (current?.count ?? 0) + 1;
                    return { state: { count }, result: count };
                })
            )
        );

        expect(await storage.get(key)).toEqual({ count: 25 });
    });

    test.each([
        ["token-bucket", () => new TokenBucket(5, 60000, undefined, storage)],
        ["fixed-window", () => new FixedWindowCounter(5, 60000, storage)],
        ["sliding-window-log", () => new SlidingWindowLog(5, 60000, storage)],
        ["sliding-window-counter", () => new SlidingWindowCounter(5, 60000, storage)]
    ])("%s should not over-admit concurrent requests", async (algorithm, createLimiter) => {
        const identifier = `concurrency-test-${Date.now()}`;
        await storage.delete(`ratelimit:${algorithm}:${identifier}`);
        const limiter = createLimiter();

        const results = await Promise.all(
            Array.from({ length: 20 }, () => limiter.processRequest(identifier))
        );

        expect(results.filter(result => result.allowed)).toHaveLength(5);

        await storage.delete(`ratelimit:${algorithm}:${identifier}`);
    });
});

describe("Rate limiter key expiry", () => {
    test.each([
        ["token-bucket", () => new TokenBucket(4, 2, 1000, storage), 2000],
        ["fixed-window", () => new FixedWindowCounter(5, 3000, storage), 3000],
        ["sliding-window-log", () => new SlidingWindowLog(5, 3000, storage), 3000],
        ["sliding-window-counter", () => new SlidingWindowCounter(5, 3000, storage), 6000]
    ])("%s should store state with a TTL", async (algorithm, createLimiter, expectedTtl) => {
        const identifier = `ttl-test-${Date.now()}`;
        const key = `ratelimit:${algorithm}:${identifier}`;

        await createLimiter().processRequest(identifier);

        const ttl = await redisClient.pTTL(key);

        expect(ttl).toBeGreaterThan(0);
        expect(ttl).toBeLessThanOrEqual(expectedTtl);

        await storage.delete(key);
    });
});
