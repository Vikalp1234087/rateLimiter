const TokenBucket = require('../src/algorithms/token-bucket');

describe('TokenBucket', () => {
    let now;

    beforeEach(() => {
        now = 1000;
        jest.spyOn(Date, 'now').mockImplementation(() => now);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('allows requests while tokens are available', () => {
        const limiter = new TokenBucket(3, 1000);

        expect(limiter.allowRequest('user-1')).toBe(true);
        expect(limiter.allowRequest('user-1')).toBe(true);
        expect(limiter.allowRequest('user-1')).toBe(true);

        const denied = limiter.processRequest('user-1');
        expect(denied.allowed).toBe(false);
        expect(denied.remaining).toBe(0);
    });

    test('refills one token after the refill interval', () => {
        const limiter = new TokenBucket(2, 1000);

        expect(limiter.allowRequest('user-1')).toBe(true);
        expect(limiter.allowRequest('user-1')).toBe(true);
        expect(limiter.allowRequest('user-1')).toBe(false);

        now += 1000;

        const refilled = limiter.processRequest('user-1');
        expect(refilled.allowed).toBe(true);
        expect(refilled.remaining).toBe(0);
    });

    test('returns standard request result data', () => {
        const limiter = new TokenBucket(5, 1000);

        const result = limiter.processRequest('user-1');

        expect(result).toEqual({
            allowed: true,
            limit: 5,
            remaining: 4,
            retryAfterMs: 0
        });
    });

    test('does not refill beyond capacity', () => {
        const limiter = new TokenBucket(2, 2, 1000);

        limiter.allowRequest('user-1');
        now += 5000;

        const result = limiter.processRequest('user-1');
        expect(result.allowed).toBe(true);
        expect(result.remaining).toBe(1);
    });

    test('supports refillRate and refillInterval arguments', () => {
        const limiter = new TokenBucket(5, 2, 1000);

        limiter.allowRequest('user-1');
        limiter.allowRequest('user-1');
        limiter.allowRequest('user-1');

        now += 1000;

        const result = limiter.processRequest('user-1');
        expect(result.allowed).toBe(true);
        expect(result.remaining).toBe(3);
    });

    test('rejects invalid constructor values', () => {
        expect(() => new TokenBucket(0, 1000)).toThrow(TypeError);
        expect(() => new TokenBucket(5, 0)).toThrow(TypeError);
    });
});
