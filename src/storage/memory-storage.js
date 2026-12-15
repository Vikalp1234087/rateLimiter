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

    async update(key, updater) {
        const { state, result } = updater(this.values.get(key) ?? null);
        this.values.set(key, state);
        return result;
    }

    async delete(key) {
        this.values.delete(key);
    }
}

module.exports = MemoryStorage;
