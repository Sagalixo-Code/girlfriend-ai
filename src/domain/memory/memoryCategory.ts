export const MEMORY_CATEGORIES = ["working", "episodic", "semantic", "relationship"] as const
export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number]

export const isMemoryCategory = (value: unknown): value is MemoryCategory => MEMORY_CATEGORIES.includes(value as MemoryCategory)

export const PERSISTENT_CATEGORIES: readonly MemoryCategory[] = ["episodic", "semantic", "relationship"]
