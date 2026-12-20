import type { Picker } from "../../shared/random.js"
import { type CharacterStats, type Mood, type StatEffects, clamp } from "./mood.js"
import type { Relationship } from "./relationship.js"

export interface PersonalityPolicy {
    moodOf(stats: CharacterStats): Mood
    decay(stats: CharacterStats): CharacterStats
    idleEffects: StatEffects
    petName(mood: Mood, relationship: Relationship, picker: Picker, pets: readonly string[]): string
    decoration: { stretchChance: number; openerChance: number; closerChance: number; emojiChance: number }
    outingFollowUpAfterTurns: number
    jealousFollowUp: { minJealousy: number; chance: number }
    lateNight: { beforeHour: number; chance: number }
    longMessageWords: number
    repeatsBeforeComplaint: number
    pendingTtlTurns: number
    autoRememberMinConfidence: number
}

export const defaultPersonality: PersonalityPolicy = {
    moodOf(stats) {
        if (stats.anger >= 35) return "angry"
        if (stats.jealousy >= 50) return "jealous"
        if (stats.affection <= 30) return "sad"
        return "loving"
    },
    decay(stats) {
        return {
            anger: clamp(stats.anger - 6),
            jealousy: clamp(stats.jealousy - 4),
            affection: clamp(stats.affection + (70 - stats.affection) * 0.05),
        }
    },
    idleEffects: { jealousy: 10, affection: -3 },
    petName(mood, relationship, picker, pets) {
        if (mood === "angry") return relationship.userName
        const pool = relationship.nickname ? [...pets, relationship.nickname, relationship.nickname] : pets
        return picker.pick(pool)
    },
    decoration: { stretchChance: 0.25, openerChance: 0.3, closerChance: 0.35, emojiChance: 0.4 },
    outingFollowUpAfterTurns: 4,
    jealousFollowUp: { minJealousy: 35, chance: 0.2 },
    lateNight: { beforeHour: 5, chance: 0.2 },
    longMessageWords: 12,
    repeatsBeforeComplaint: 2,
    pendingTtlTurns: 3,
    autoRememberMinConfidence: 0.6,
}
