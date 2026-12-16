const FixedWindowCounter = require("../src/algorithms/fixed-window");
const SlidingWindowLog = require("../src/algorithms/sliding-window");
const MemoryStorage = require("../src/storage/memory-storage");

describe.each([
    ["fixed-window", FixedWindowCounter],
    ["sliding-window-log", SlidingWindowLog]
])("%s configuration validation", (_name, Algorithm) => {
    let storage;

    beforeEach(() => {
        storage = new MemoryStorage();
    });

    test("rejects a non-positive or non-integer request limit", () => {
        for (const limit of [0, -1, 1.5, NaN, Infinity]) {
            expect(() => new Algorithm(limit, 1000, storage)).toThrow(TypeError);
        }
    });

    test("rejects a non-positive or non-finite window duration", () => {
        for (const duration of [0, -1, NaN, Infinity]) {
            expect(() => new Algorithm(5, duration, storage)).toThrow(TypeError);
        }
    });
});