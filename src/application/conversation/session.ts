import { type CharacterStats, INITIAL_STATS, type Mood } from "../../domain/character/mood.js"
import { type DialogueState, IDLE } from "../../domain/conversation/dialogueState.js"
import { WorkingMemory } from "../memory/workingMemory.js"

export interface Session {
    stats: CharacterStats
    mood: Mood
    dialogue: DialogueState
    working: WorkingMemory
}

export function createSession(stats: CharacterStats = INITIAL_STATS, mood: Mood = "loving"): Session {
    return { stats, mood, dialogue: IDLE, working: new WorkingMemory() }
}
