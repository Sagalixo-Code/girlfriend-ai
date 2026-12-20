import type { MemoryRecord } from "../memory/memoryRecord.js"

export interface Relationship {
    userName: string
    nickname?: string
    emojis: boolean
}

export const RELATIONSHIP_KEYS = {
    nickname: "pref.nickname",
    emojis: "pref.emoji",
    userName: "name",
} as const

export function relationshipFrom(records: readonly MemoryRecord[], defaultName: string): Relationship {
    const find = (category: string, key: string) => records.find((r) => r.category === category && r.key === key)?.value
    const nickname = find("relationship", RELATIONSHIP_KEYS.nickname)
    const name = find("semantic", RELATIONSHIP_KEYS.userName)
    return {
        userName: nickname ?? name ?? defaultName,
        nickname,
        emojis: find("relationship", RELATIONSHIP_KEYS.emojis) !== "off",
    }
}
