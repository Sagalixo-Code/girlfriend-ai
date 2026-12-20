import type { MemoryCategory } from "../../domain/memory/memoryCategory.js"
import type { MemoryRecord } from "../../domain/memory/memoryRecord.js"
import type { MemoryFilter, MemoryRepository } from "./memoryRepository.js"

export class RoutingMemoryRepository implements MemoryRepository {
    constructor(
        private readonly byCategory: Partial<Record<MemoryCategory, MemoryRepository>>,
        private readonly fallback: MemoryRepository
    ) {}

    private repoFor(category: MemoryCategory) {
        return this.byCategory[category] ?? this.fallback
    }
    private all(): MemoryRepository[] {
        return [...new Set([...Object.values(this.byCategory), this.fallback])] as MemoryRepository[]
    }

    async findById(id: string) {
        for (const repo of this.all()) {
            const found = await repo.findById(id)
            if (found) return found
        }
        return undefined
    }
    findByKey(category: MemoryCategory, key: string) {
        return this.repoFor(category).findByKey(category, key)
    }
    async findAll(filter?: MemoryFilter) {
        if (filter?.category) return this.repoFor(filter.category).findAll(filter)
        return (await Promise.all(this.all().map((r) => r.findAll(filter)))).flat()
    }
    save(record: MemoryRecord) {
        return this.repoFor(record.category).save(record)
    }
    async delete(id: string) {
        let deleted = false
        for (const repo of this.all()) deleted = (await repo.delete(id)) || deleted
        return deleted
    }
}
