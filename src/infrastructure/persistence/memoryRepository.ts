import type { MemoryCategory } from "../../domain/memory/memoryCategory.js"
import type { MemoryRecord } from "../../domain/memory/memoryRecord.js"

export interface MemoryFilter {
    category?: MemoryCategory
    keyPrefix?: string
}

export interface MemoryRepository {
    findById(id: string): Promise<MemoryRecord | undefined>
    findByKey(category: MemoryCategory, key: string): Promise<MemoryRecord | undefined>
    findAll(filter?: MemoryFilter): Promise<MemoryRecord[]>
    save(record: MemoryRecord): Promise<void>
    delete(id: string): Promise<boolean>
}

export const matchesFilter = (record: MemoryRecord, filter: MemoryFilter = {}): boolean =>
    (!filter.category || record.category === filter.category) && (!filter.keyPrefix || record.key.startsWith(filter.keyPrefix))
