const FixedWindowCounter = require("../src/algorithms/fixed-window");
const MemoryStorage = require("../src/storage/memory-storage");

describe("FixedWindowCounter", () => {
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
        const limiter = new FixedWindowCounter(2, 1000, storage);

        expect(await limiter.allowRequest("client-1")).toBe(true);
        const finalAllowed = await limiter.processRequest("client-1");
        expect(finalAllowed).toEqual({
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

    test("resets the counter when the window duration elapses", async () => {
        const limiter = new FixedWindowCounter(1, 1000, storage);

        expect(await limiter.allowRequest("client-1")).toBe(true);
        expect(await limiter.allowRequest("client-1")).toBe(false);

        now += 999;
        expect(await limiter.allowRequest("client-1")).toBe(false);

        now += 1;
        expect(await limiter.allowRequest("client-1")).toBe(true);
    });

    test("keeps request counts independent per identifier", async () => {
        const limiter = new FixedWindowCounter(1, 1000, storage);

        expect(await limiter.allowRequest("client-a")).toBe(true);
        expect(await limiter.allowRequest("client-a")).toBe(false);
        expect(await limiter.allowRequest("client-b")).toBe(true);
    });

    test("rejects invalid limits, durations, and storage", () => {
        expect(() => new FixedWindowCounter(0, 1000, storage)).toThrow(TypeError);
        expect(() => new FixedWindowCounter(1, 0, storage)).toThrow(TypeError);
        expect(() => new FixedWindowCounter(1, 1000, null)).toThrow(TypeError);
    });
});
