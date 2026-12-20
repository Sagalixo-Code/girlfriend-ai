export type Mood = "loving" | "jealous" | "angry" | "sad"
export type Stat = "affection" | "jealousy" | "anger"
export type CharacterStats = Readonly<Record<Stat, number>>
export type StatEffects = Partial<Record<Stat, number>>

export const INITIAL_STATS: CharacterStats = { affection: 70, jealousy: 0, anger: 0 }

export const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n))

export function applyEffects(stats: CharacterStats, effects: StatEffects = {}): CharacterStats {
    const next = { ...stats }
    for (const key of Object.keys(effects) as Stat[]) {
        next[key] = clamp(next[key] + (effects[key] ?? 0))
    }
    return next
}

export function sameStats(a: CharacterStats, b: CharacterStats): boolean {
    return a.affection === b.affection && a.jealousy === b.jealousy && a.anger === b.anger
}
