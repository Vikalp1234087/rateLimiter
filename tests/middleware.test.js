const express = require("express");
const request = require("supertest");
const MemoryStorage = require("../src/storage/memory-storage");

const {
    createRateLimiterMiddleware
} = require("../src/middleware/rateLimiter");

describe("Rate Limiter Integration Tests", () => {
    let app;

    beforeEach(() => {
        app = express();

        const { rateLimiter } = createRateLimiterMiddleware({
            algorithm: "token-bucket",
            capacity: 2,
            refillRate: 1,
            refillInterval: 5000,
            storage: new MemoryStorage()
        });

        app.use(rateLimiter);

        app.get("/test", (req, res) => {
            res.status(200).json({
                message: "Success"
            });
        });
    });

    test("should reject requests exceeding the limit", async () => {
        const first = await request(app).get("/test");
        const second = await request(app).get("/test");
        const third = await request(app).get("/test");

        expect(first.status).toBe(200);
        expect(second.status).toBe(200);
        expect(third.status).toBe(429);

        expect(third.body.error).toBe("Too Many Requests");
    });
});



test("should maintain independent limits for different users", async () => {
    const { rateLimiter } = createRateLimiterMiddleware(
        {
            algorithm: "token-bucket",
            capacity: 2,
            refillRate: 1,
            refillInterval: 5000,
            storage: new MemoryStorage()
        },
        req => `user:${req.headers["x-user-id"]}`
    );

    const app = express();
    app.use(rateLimiter);

    app.get("/test", (req, res) => {
        res.status(200).send("Success");
    });

    // User A exhausts their limit
    await request(app).get("/test").set("x-user-id", "A");
    await request(app).get("/test").set("x-user-id", "A");

    const userAThird = await request(app)
        .get("/test")
        .set("x-user-id", "A");

    // User B should still have their own bucket
    const userBFirst = await request(app)
        .get("/test")
        .set("x-user-id", "B");

    expect(userAThird.status).toBe(429);
    expect(userBFirst.status).toBe(200);
});


test("should maintain independent limits for different API keys", async () => {
    const {
        rateLimiter,
        limiter
    } = createRateLimiterMiddleware(
        {
            algorithm: "token-bucket",
            capacity: 2,
            refillRate: 1,
            refillInterval: 5000,
            storage: new MemoryStorage()
        }
    );

    const app = express();
    app.use(rateLimiter);

    app.get("/test", (req, res) => {
        res.status(200).send("Success");
    });

    const keyA = "secret-api-key-A";
    const keyB = "secret-api-key-B";

    await request(app).get("/test").set("x-api-key", keyA);
    await request(app).get("/test").set("x-api-key", keyA);

    const keyAThird = await request(app)
        .get("/test")
        .set("x-api-key", keyA);

    const keyBFirst = await request(app)
        .get("/test")
        .set("x-api-key", keyB);

    expect(keyAThird.status).toBe(429);
    expect(keyBFirst.status).toBe(200);

    // Raw API keys must not appear in limiter storage
    const storage = JSON.stringify(limiter);

    expect(storage).not.toContain(keyA);
    expect(storage).not.toContain(keyB);
});

test("should return correct rate limit headers", async () => {
    const { rateLimiter } = createRateLimiterMiddleware({
        algorithm: "token-bucket",
        capacity: 2,
        refillRate: 1,
        refillInterval: 5000,
        storage: new MemoryStorage()
    });

    const app = express();
    app.use(rateLimiter);

    app.get("/test", (req, res) => {
        res.send("Success");
    });

    const first = await request(app).get("/test");
    const second = await request(app).get("/test");
    const third = await request(app).get("/test");

    expect(first.headers["x-ratelimit-limit"]).toBe("2");
    expect(first.headers["x-ratelimit-remaining"]).toBe("1");

    expect(second.headers["x-ratelimit-remaining"]).toBe("0");

    expect(third.headers["x-ratelimit-limit"]).toBe("2");
    expect(third.headers["x-ratelimit-remaining"]).toBe("0");
    expect(third.headers["retry-after"]).toBeDefined();
});


test("should prioritize user ID over API key and IP", async () => {
    const { rateLimiter } = createRateLimiterMiddleware({
        algorithm: "token-bucket",
        capacity: 2,
        refillRate: 1,
        refillInterval: 5000,
        storage: new MemoryStorage()
    });

    const app = express();
    app.use((req, res, next) => {
        req.user = { id: "123" };
        next();
    });

    app.use(rateLimiter);

    app.get("/test", (req, res) => {
        res.json(req.rateLimiter);
    });

    const response = await request(app)
        .get("/test")
        .set("x-api-key", "abc123");

    expect(response.status).toBe(200);
    expect(response.body.identifierType).toBe("user");
    expect(response.body.key).toBe("user:123");
});


test("should enforce limits for concurrent requests", async () => {
    const { rateLimiter } = createRateLimiterMiddleware({
        algorithm: "token-bucket",
        capacity: 2,
        refillRate: 1,
        refillInterval: 60000,
        storage: new MemoryStorage()
    });

    const app = express();
    app.use(rateLimiter);

    app.get("/test", (req, res) => {
        res.send("Success");
    });

    const requests = Array.from(
        { length: 5 },
        () => request(app).get("/test")
    );

    const responses = await Promise.all(requests);

    const successful = responses.filter(r => r.status === 200);
    const rejected = responses.filter(r => r.status === 429);

    expect(successful).toHaveLength(2);
    expect(rejected).toHaveLength(3);
});

test("should return an error response when storage fails", async () => {
    const failingStorage = new MemoryStorage();
    failingStorage.update = jest.fn().mockRejectedValue(new Error("Redis unavailable"));

    const { rateLimiter } = createRateLimiterMiddleware({
        algorithm: "token-bucket",
        capacity: 2,
        refillRate: 1,
        refillInterval: 5000,
        storage: failingStorage
    });

    const app = express();
    app.get("/test", rateLimiter, (req, res) => {
        res.send("Success");
    });

    const response = await request(app).get("/test");

    expect(response.status).toBe(500);
});

test("combinedRateLimiter should forward storage errors to Express", async () => {
    const {
        combinedRateLimiter,
        limiter
    } = require("../src/middleware/rateLimiter");

    const spy = jest
        .spyOn(limiter, "processRequest")
        .mockRejectedValue(new Error("Redis unavailable"));

    const app = express();
    app.get("/test", combinedRateLimiter, (req, res) => {
        res.send("Success");
    });

    const response = await request(app).get("/test");

    expect(response.status).toBe(500);
    spy.mockRestore();
});
