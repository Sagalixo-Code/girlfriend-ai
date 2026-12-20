import { type IdGenerator } from "../../shared/clock.js"
import { type Specification, failures, spec } from "../../shared/specification.js"
import { type MemoryCategory, isMemoryCategory } from "./memoryCategory.js"

export type MemorySource =
    | { kind: "user_message"; messageId?: string }
    | { kind: "inferred"; messageId?: string }
    | { kind: "llm"; messageId?: string }
    | { kind: "system" }

export interface MemoryRecord {
    id: string
    category: MemoryCategory
    key: string
    value: string
    confidence: number
    createdAt: string
    updatedAt: string
    expiresAt?: string
    source: MemorySource
    metadata?: Record<string, string>
}

export interface NewMemory {
    category: MemoryCategory
    key: string
    value: string
    confidence?: number
    expiresAt?: Date
    source?: MemorySource
    metadata?: Record<string, string>
}

export function createMemoryRecord(input: NewMemory, now: Date, ids: IdGenerator): MemoryRecord {
    const iso = now.toISOString()
    return {
        id: ids.next(),
        category: input.category,
        key: input.key.trim(),
        value: input.value.trim(),
        confidence: input.confidence ?? 0.8,
        createdAt: iso,
        updatedAt: iso,
        expiresAt: input.expiresAt?.toISOString(),
        source: input.source ?? { kind: "system" },
        metadata: input.metadata,
    }
}

export const isExpired = (record: Pick<MemoryRecord, "expiresAt">, now: Date): boolean =>
    record.expiresAt !== undefined && new Date(record.expiresAt).getTime() <= now.getTime()

export const MEMORY_RULES: readonly Specification<MemoryRecord>[] = [
    spec("category must be known", (r) => isMemoryCategory(r.category)),
    spec("key must not be empty", (r) => r.key.length > 0),
    spec("key must be at most 80 characters", (r) => r.key.length <= 80),
    spec("value must not be empty", (r) => r.value.length > 0),
    spec("value must be at most 500 characters", (r) => r.value.length <= 500),
    spec("confidence must be between 0 and 1", (r) => r.confidence >= 0 && r.confidence <= 1),
    spec("working memory must expire", (r) => r.category !== "working" || r.expiresAt !== undefined),
    spec("expiresAt must be a valid date", (r) => r.expiresAt === undefined || !Number.isNaN(Date.parse(r.expiresAt))),
]

export const validateMemory = (record: MemoryRecord): string[] => failures(record, MEMORY_RULES)

export function isMemoryRecordShape(value: unknown): value is MemoryRecord {
    if (typeof value !== "object" || value === null) return false
    const r = value as Record<string, unknown>
    return (
        typeof r.id === "string" &&
        isMemoryCategory(r.category) &&
        typeof r.key === "string" &&
        typeof r.value === "string" &&
        typeof r.confidence === "number" &&
        typeof r.createdAt === "string" &&
        typeof r.updatedAt === "string" &&
        typeof r.source === "object" &&
        r.source !== null
    )
}
