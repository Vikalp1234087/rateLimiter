const TokenBucket = require('../src/algorithms/token-bucket');
const MemoryStorage = require('../src/storage/memory-storage');

describe('TokenBucket', () => {
    let now;
    let storage;

    beforeEach(() => {
        now = 1000;
        storage = new MemoryStorage();
        jest.spyOn(Date, 'now').mockImplementation(() => now);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('allows requests while tokens are available', async () => {
        const limiter = new TokenBucket(3, 1000, undefined, storage);

        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(true);

        const denied = await limiter.processRequest('user-1');
        expect(denied.allowed).toBe(false);
        expect(denied.remaining).toBe(0);
    });

    test('refills one token after the refill interval', async () => {
        const limiter = new TokenBucket(2, 1000, undefined, storage);

        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(false);

        now += 1000;

        const refilled = await limiter.processRequest('user-1');
        expect(refilled.allowed).toBe(true);
        expect(refilled.remaining).toBe(0);
    });

    test('starts the refill interval when a bucket is created', async () => {
        const limiter = new TokenBucket(2, 1000, undefined, storage);

        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(false);

        now += 999;
        expect(await limiter.allowRequest('user-1')).toBe(false);

        now += 1;
        expect(await limiter.allowRequest('user-1')).toBe(true);
    });

    test('returns standard request result data', async () => {
        const limiter = new TokenBucket(5, 1000, undefined, storage);

        const result = await limiter.processRequest('user-1');

        expect(result).toEqual({
            allowed: true,
            limit: 5,
            remaining: 4,
            retryAfterMs: 0
        });
    });

    test('does not refill beyond capacity', async () => {
        const limiter = new TokenBucket(2, 2, 1000, storage);

        await limiter.allowRequest('user-1');
        now += 5000;

        const result = await limiter.processRequest('user-1');
        expect(result.allowed).toBe(true);
        expect(result.remaining).toBe(1);
    });

    test('supports refillRate and refillInterval arguments', async () => {
        const limiter = new TokenBucket(5, 2, 1000, storage);

        await limiter.allowRequest('user-1');
        await limiter.allowRequest('user-1');
        await limiter.allowRequest('user-1');

        now += 1000;

        const result = await limiter.processRequest('user-1');
        expect(result.allowed).toBe(true);
        expect(result.remaining).toBe(3);
    });

    test('rejects invalid constructor values', () => {
        expect(() => new TokenBucket(0, 1000, undefined, storage)).toThrow(TypeError);
        expect(() => new TokenBucket(5, 0, undefined, storage)).toThrow(TypeError);
        expect(() => new TokenBucket(5, 1000, undefined, null)).toThrow(TypeError);
    });

    test('does not over-admit concurrent requests for the same key', async () => {
        const limiter = new TokenBucket(3, 1000, undefined, storage);

        const results = await Promise.all(
            Array.from({ length: 10 }, () => limiter.processRequest('user-1'))
        );

        expect(results.filter(result => result.allowed)).toHaveLength(3);
        expect((await storage.get('ratelimit:token-bucket:user-1')).tokens).toBe(0);
    });

    test('starts a new refill interval when an expired bucket is recreated', async () => {
        const limiter = new TokenBucket(2, 1000, undefined, storage);

        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(false);

        now = 4200;
        await storage.delete('ratelimit:token-bucket:user-1');

        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(true);
        expect(await limiter.allowRequest('user-1')).toBe(false);

        now = 5199;
        expect(await limiter.allowRequest('user-1')).toBe(false);

        now = 5200;
        expect(await limiter.allowRequest('user-1')).toBe(true);
    });
});
