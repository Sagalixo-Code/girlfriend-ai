import type { MemoryCategory } from "../../domain/memory/memoryCategory.js"
import type { MemoryRecord } from "../../domain/memory/memoryRecord.js"
import type { Logger } from "../../shared/logger.js"
import type { MemoryFilter, MemoryRepository } from "../persistence/memoryRepository.js"

export class LoggingMemoryRepository implements MemoryRepository {
    constructor(
        private readonly inner: MemoryRepository,
        private readonly logger: Logger
    ) {}
    findById(id: string) {
        return this.inner.findById(id)
    }
    findByKey(category: MemoryCategory, key: string) {
        return this.inner.findByKey(category, key)
    }
    findAll(filter?: MemoryFilter) {
        return this.inner.findAll(filter)
    }
    async save(record: MemoryRecord) {
        await this.inner.save(record)
        this.logger.debug(`memory saved ${record.category}/${record.key}`)
    }
    async delete(id: string) {
        const deleted = await this.inner.delete(id)
        this.logger.debug(`memory delete ${id}: ${deleted}`)
        return deleted
    }
}

export class CachingMemoryRepository implements MemoryRepository {
    private all: MemoryRecord[] | undefined
    constructor(private readonly inner: MemoryRepository) {}

    findById(id: string) {
        return this.inner.findById(id)
    }
    findByKey(category: MemoryCategory, key: string) {
        return this.inner.findByKey(category, key)
    }
    async findAll(filter?: MemoryFilter) {
        this.all ??= await this.inner.findAll()
        return this.all
            .filter((r) => (!filter?.category || r.category === filter.category) && (!filter?.keyPrefix || r.key.startsWith(filter.keyPrefix)))
            .map((r) => structuredClone(r))
    }
    async save(record: MemoryRecord) {
        this.all = undefined
        await this.inner.save(record)
    }
    async delete(id: string) {
        this.all = undefined
        return this.inner.delete(id)
    }
}
