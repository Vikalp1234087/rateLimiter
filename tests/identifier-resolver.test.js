const {
    resolveIdentifier,
    hashIdentifier,
    buildIdentifierKey
} = require('../src/utils/identifier-resolver');

function mockRequest(overrides = {}) {
    return {
        ip: '192.168.1.10',
        headers: {},
        get(name) {
            return this.headers[name.toLowerCase()] || undefined;
        },
        ...overrides
    };
}

describe('resolveIdentifier', () => {
    test('uses an authenticated user before other identifiers', () => {
        const req = mockRequest({
            user: { id: 'user-123' },
            headers: { 'x-api-key': 'api-secret' }
        });

        expect(resolveIdentifier(req)).toEqual({
            type: 'user',
            value: 'user-123',
            key: 'user:user-123'
        });
    });

    test('uses an API key when the user is not authenticated', () => {
        const req = mockRequest({
            headers: { 'x-api-key': 'api-secret' }
        });

        expect(resolveIdentifier(req)).toEqual({
            type: 'api-key',
            value: 'api-secret',
            key: 'api-key:api-secret'
        });
    });

    test('builds a hashed API-key storage key', () => {
        const identifier = resolveIdentifier(mockRequest({
            headers: { 'x-api-key': 'api-secret' }
        }));

        const hashedKey = buildIdentifierKey(identifier);

        expect(hashedKey).toBe(`api-key:${hashIdentifier('api-secret')}`);
        expect(hashedKey).not.toContain('api-secret');
    });

    test('uses IP as the final fallback', () => {
        expect(resolveIdentifier(mockRequest())).toEqual({
            type: 'ip',
            value: '192.168.1.10',
            key: 'ip:192.168.1.10'
        });
    });
});
