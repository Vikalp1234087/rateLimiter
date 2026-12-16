const SlidingWindowCounter = require("../src/algorithms/sliding-window-counter");
const MemoryStorage = require("../src/storage/memory-storage");

describe("SlidingWindowCounter", () => {
    let now;
    let storage;

    beforeEach(() => {
        now = 1000;
        storage = new MemoryStorage();
        jest.spyOn(Date, "now").mockImplementation(() => now);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test("allows requests up to the configured limit", async () => {
        const limiter = new SlidingWindowCounter(2, 1000, storage);

        expect(await limiter.allowRequest("client-1")).toBe(true);
        const lastAllowed = await limiter.processRequest("client-1");
        expect(lastAllowed).toEqual({
            allowed: true,
            limit: 2,
            remaining: 0,
            retryAfterMs: 0
        });

        const denied = await limiter.processRequest("client-1");
        expect(denied.allowed).toBe(false);
        expect(denied.remaining).toBe(0);
        expect(denied.retryAfterMs).toBe(1000);
    });

    test("weights previous-window requests as the current window advances", async () => {
        const limiter = new SlidingWindowCounter(4, 1000, storage);

        await limiter.allowRequest("client-1");
        await limiter.allowRequest("client-1");

        now = 2000;
        expect((await limiter.processRequest("client-1")).allowed).toBe(true);
        expect((await limiter.processRequest("client-1")).allowed).toBe(true);

        now = 2500;
        const finalAllowed = await limiter.processRequest("client-1");
        expect(finalAllowed).toEqual({
            allowed: true,
            limit: 4,
            remaining: 0,
            retryAfterMs: 0
        });

        const denied = await limiter.processRequest("client-1");
        expect(denied.allowed).toBe(false);
        expect(denied.retryAfterMs).toBe(500);
    });

    test("resets the estimate after two full windows have elapsed", async () => {
        const limiter = new SlidingWindowCounter(1, 1000, storage);

        expect(await limiter.allowRequest("client-1")).toBe(true);
        expect(await limiter.allowRequest("client-1")).toBe(false);

        now = 3000;
        expect(await limiter.allowRequest("client-1")).toBe(true);
    });

    test("keeps counters independent per identifier", async () => {
        const limiter = new SlidingWindowCounter(1, 1000, storage);

        expect(await limiter.allowRequest("client-a")).toBe(true);
        expect(await limiter.allowRequest("client-a")).toBe(false);
        expect(await limiter.allowRequest("client-b")).toBe(true);
    });

    test("rejects invalid limits, durations, and storage", () => {
        expect(() => new SlidingWindowCounter(0, 1000, storage)).toThrow(TypeError);
        expect(() => new SlidingWindowCounter(1, 0, storage)).toThrow(TypeError);
        expect(() => new SlidingWindowCounter(1, 1000, null)).toThrow(TypeError);
    });
});
