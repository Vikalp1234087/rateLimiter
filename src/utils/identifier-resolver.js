    const crypto = require("crypto");

    function getAuthenticatedUserId(req) {
        if (typeof req.isAuthenticated === "function" && !req.isAuthenticated()) {
            return null;
        }

        const user = req.user;

        if (!user) {
            return req.authenticatedUserId || req.auth?.userId || req.auth?.id || null;
        }

        return user.id ?? user.userId ?? req.authenticatedUserId ?? null;
    }

    function getApiKey(req) {
        const headerApiKey = (
            req.get?.("x-api-key") ||
            req.headers?.["x-api-key"]
        )?.trim();

        if (headerApiKey) {
            return headerApiKey;
        }

        const authorization = (
            req.get?.("authorization") ||
            req.headers?.authorization
        )?.trim();

        if (!authorization) return null;

        const apiKeyMatch = authorization.match(/^ApiKey\s+(.+)$/i);

        return apiKeyMatch ? apiKeyMatch[1].trim() : null;
    }

    function getIpAddress(req) {
        if (req.ip) {
            return req.ip;
        }

        const forwarded = req.headers?.["x-forwarded-for"];
        if (typeof forwarded === "string" && forwarded.length > 0) {
            return forwarded.split(",")[0].trim();
        }

        return req.socket?.remoteAddress || "unknown";
    }

    function resolveIdentifier(req) {
        const userId = getAuthenticatedUserId(req);

        if (userId) {
            return {
                type: "user",
                value: String(userId),
                key: `user:${userId}`
            };
        }

        const apiKey = getApiKey(req);

        if (apiKey) {
            return {
                type: "api-key",
                value: apiKey
            };
        }

        const ip = getIpAddress(req);

        return {
            type: "ip",
            value: ip,
            key: `ip:${ip}`
        };
    }

    function hashIdentifier(value) {
        return crypto
            .createHash("sha256")
            .update(String(value), "utf8")
            .digest("hex");
    }

    function buildIdentifierKey(identifier) {
        if (!identifier?.type || !identifier?.value) {
            throw new TypeError("A resolved identifier is required");
        }

        if (identifier.type === "api-key") {
            return `api-key:${hashIdentifier(identifier.value)}`;
        }

        return `${identifier.type}:${identifier.value}`;
    }



    module.exports = {
        resolveIdentifier,
        getAuthenticatedUserId,
        getApiKey,
        getIpAddress,
        hashIdentifier,
        buildIdentifierKey
    };
