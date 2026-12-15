class MemoryStorage {
    constructor() {
        this.values = new Map();
    }

    async get(key) {
        return this.values.get(key) ?? null;
    }

    async set(key, value) {
        this.values.set(key, value);
    }

    async delete(key) {
        this.values.delete(key);
    }
}

module.exports = MemoryStorage;
