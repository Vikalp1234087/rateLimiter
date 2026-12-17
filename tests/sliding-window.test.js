const SlidingWindowLog = require("../src/algorithms/sliding-window");
const MemoryStorage = require("../src/storage/memory-storage");

describe("SlidingWindowLog", () => {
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

    test("allows requests up to the configured limit and reports retry delay", async () => {
        const limiter = new SlidingWindowLog(2, 1000, storage);

        expect(await limiter.allowRequest("client-1")).toBe(true);
        expect(await limiter.allowRequest("client-1")).toBe(true);

        const denied = await limiter.processRequest("client-1");
        expect(denied).toEqual({
            allowed: false,
            limit: 2,
            remaining: 0,
            retryAfterMs: 1000
        });
    });

    test("expires requests at the exact sliding-window boundary", async () => {
        const limiter = new SlidingWindowLog(1, 1000, storage);

        expect(await limiter.allowRequest("client-1")).toBe(true);
        now = 1999;
        expect(await limiter.allowRequest("client-1")).toBe(false);

        now = 2000;
        expect(await limiter.allowRequest("client-1")).toBe(true);
    });

    test("uses the oldest active request to calculate retry delay", async () => {
        const limiter = new SlidingWindowLog(2, 1000, storage);

        await limiter.allowRequest("client-1");
        now += 300;
        await limiter.allowRequest("client-1");

        const denied = await limiter.processRequest("client-1");
        expect(denied.allowed).toBe(false);
        expect(denied.retryAfterMs).toBe(700);

        now += 700;
        expect(await limiter.allowRequest("client-1")).toBe(true);
    });

    test("keeps request logs independent per identifier", async () => {
        const limiter = new SlidingWindowLog(1, 1000, storage);

        expect(await limiter.allowRequest("client-a")).toBe(true);
        expect(await limiter.allowRequest("client-a")).toBe(false);
        expect(await limiter.allowRequest("client-b")).toBe(true);
    });

    test("rejects invalid limits, durations, and storage", () => {
        expect(() => new SlidingWindowLog(0, 1000, storage)).toThrow(TypeError);
        expect(() => new SlidingWindowLog(1, 0, storage)).toThrow(TypeError);
        expect(() => new SlidingWindowLog(1, 1000, null)).toThrow(TypeError);
    });
});
