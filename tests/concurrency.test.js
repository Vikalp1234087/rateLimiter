const FixedWindowCounter = require("../src/algorithms/fixed-window");
const SlidingWindowLog = require("../src/algorithms/sliding-window");
const SlidingWindowCounter = require("../src/algorithms/sliding-window-counter");
const TokenBucket = require("../src/algorithms/token-bucket");
const MemoryStorage = require("../src/storage/memory-storage");

const REQUEST_LIMIT = 7;
const CONCURRENT_REQUESTS = 50;
const WINDOW_DURATION = 60_000;

const algorithms = [
    ["token-bucket", storage => new TokenBucket(REQUEST_LIMIT, WINDOW_DURATION, undefined, storage)],
    ["fixed-window", storage => new FixedWindowCounter(REQUEST_LIMIT, WINDOW_DURATION, storage)],
    ["sliding-window-log", storage => new SlidingWindowLog(REQUEST_LIMIT, WINDOW_DURATION, storage)],
    ["sliding-window-counter", storage => new SlidingWindowCounter(REQUEST_LIMIT, WINDOW_DURATION, storage)]
];

describe.each(algorithms)("%s concurrent request handling", (_name, createLimiter) => {
    test(`admits only ${REQUEST_LIMIT} of ${CONCURRENT_REQUESTS} simultaneous requests for one key`, async () => {
        const storage = new MemoryStorage();
        const limiter = createLimiter(storage);

        const results = await Promise.all(
            Array.from({ length: CONCURRENT_REQUESTS }, () =>
                limiter.processRequest("shared-client")
            )
        );

        expect(results.filter(result => result.allowed)).toHaveLength(REQUEST_LIMIT);
        expect(results.filter(result => !result.allowed)).toHaveLength(
            CONCURRENT_REQUESTS - REQUEST_LIMIT
        );
        expect(results.every(result => result.limit === REQUEST_LIMIT)).toBe(true);
    });

    test("keeps concurrent requests for different keys independent", async () => {
        const limiter = createLimiter(new MemoryStorage());

        const results = await Promise.all([
            ...Array.from({ length: REQUEST_LIMIT }, () =>
                limiter.processRequest("client-a")
            ),
            ...Array.from({ length: REQUEST_LIMIT }, () =>
                limiter.processRequest("client-b")
            )
        ]);

        expect(results.filter(result => result.allowed)).toHaveLength(REQUEST_LIMIT * 2);
    });
});
