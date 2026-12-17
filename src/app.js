const express = require("express");
const {
    combinedRateLimiter,
    ipRateLimiter,
    RATE_LIMIT_CONFIG
} = require("./middleware/rateLimiter");

const app = express();

// Parse incoming JSON request bodies
app.use(express.json());

app.get("/", (req, res) => {
    res.json({
        status: "ok",
        message: "Rate limiter server is running"
    });
});

app.get("/api/public", (req, res) => {
    res.json({
        message: "This endpoint is public and is not rate limited"
    });
});

app.get("/api/protected", combinedRateLimiter,ipRateLimiter, (req, res) => {
    res.json({
        message: "Request allowed"
    });
});

app.get("/api/status", (req, res) => {
    res.json(RATE_LIMIT_CONFIG);
});

module.exports = app;
