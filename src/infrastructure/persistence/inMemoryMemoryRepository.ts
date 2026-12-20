import type { MemoryCategory } from "../../domain/memory/memoryCategory.js"
import type { MemoryRecord } from "../../domain/memory/memoryRecord.js"
import { type MemoryFilter, type MemoryRepository, matchesFilter } from "./memoryRepository.js"

export class InMemoryMemoryRepository implements MemoryRepository {
    protected records = new Map<string, MemoryRecord>()

    async findById(id: string) {
        return clone(this.records.get(id))
    }
    async findByKey(category: MemoryCategory, key: string) {
        return clone([...this.records.values()].find((r) => r.category === category && r.key === key))
    }
    async findAll(filter?: MemoryFilter) {
        return [...this.records.values()].filter((r) => matchesFilter(r, filter)).map((r) => structuredClone(r))
    }
    async save(record: MemoryRecord) {
        this.records.set(record.id, structuredClone(record))
    }
    async delete(id: string) {
        return this.records.delete(id)
    }
}

const clone = (r: MemoryRecord | undefined) => (r ? structuredClone(r) : undefined)
