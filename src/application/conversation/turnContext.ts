import type { CharacterStats, Mood, StatEffects } from "../../domain/character/mood.js"
import type { Relationship } from "../../domain/character/relationship.js"
import type { PendingAction } from "../../domain/conversation/dialogueState.js"
import { EMPTY_INTERPRETATION, type Entity, type Interpretation } from "../../domain/conversation/intent.js"
import type { Message } from "../../domain/conversation/message.js"
import type { ActionOutcome } from "../../domain/conversation/outcome.js"
import type { MemoryRecord } from "../../domain/memory/memoryRecord.js"
import { type NormalizedText, normalizeText } from "../../infrastructure/nlp/normalizer.js"
import type { Session } from "./session.js"

export interface TurnContext {
    readonly message: Message
    readonly now: Date
    readonly turn: number
    readonly session: Session

    normalized: NormalizedText
    handled: boolean
    closePending?: "resolve" | "cancel" | "expire"
    openPending?: PendingAction
    outcome?: ActionOutcome
    interpretation: Interpretation
    entities: Entity[]
    relationship: Relationship
    related: MemoryRecord[]
    recalled: MemoryRecord[]
    personalQuestion: boolean
    repeated: boolean
    repeats: number
    dueReminders: MemoryRecord[]
    vars: Record<string, string>
    knownKeys: ReadonlySet<string>
    callback?: MemoryRecord
    usedCallback?: string
    askedTopic?: string
    lastPerson?: string
    extraEffects: StatEffects
    character: { before: CharacterStats; after: CharacterStats; mood: Mood }
    response: string[]
    clearPlan: boolean
    recordPlan: boolean
}

export function createTurnContext(message: Message, session: Session, now: Date, relationship: Relationship): TurnContext {
    return {
        message,
        now,
        turn: session.working.turn + 1,
        session,
        normalized: normalizeText(message.text),
        handled: false,
        interpretation: EMPTY_INTERPRETATION,
        entities: [],
        relationship,
        related: [],
        recalled: [],
        personalQuestion: false,
        repeated: false,
        repeats: 0,
        dueReminders: [],
        vars: {},
        knownKeys: new Set(),
        extraEffects: {},
        character: { before: session.stats, after: session.stats, mood: session.mood },
        response: [],
        clearPlan: false,
        recordPlan: false,
    }
}
