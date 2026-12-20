import type { StatEffects } from "../character/mood.js"
import type { Mood } from "../character/mood.js"
import type { MemoryCategory } from "../memory/memoryCategory.js"

export interface IntentDefinition {
    name: string
    weight: number
    keywords: string[]
    effects?: StatEffects
    replies: string[]
    moodReplies?: Partial<Record<Mood, string[]>>
    suppresses?: string[]
    weak?: boolean
    negatedAs?: string
    followUp?: { topic: AnswerTopic; question: string; chance?: number }
}

export type AnswerTopic = "companion" | "reason" | "detail" | "profile"

export type DialogueAct =
    | "greeting"
    | "farewell"
    | "question"
    | "statement"
    | "request"
    | "thanks"
    | "confirmation"
    | "denial"
    | "cancellation"
    | "clarification_request"
    | "uncertain"
    | "unknown"

export type Sentiment = "positive" | "neutral" | "negative"
export type QuestionType = "who" | "what" | "where" | "when" | "why" | "how"
export type EntityType = "person" | "place" | "date" | "object" | "event" | "activity"

export interface Entity {
    type: EntityType
    value: string
    role?: "companion" | "location" | "time"
    confidence: number
    memoryIds?: string[]
}

export interface ScoredIntent {
    name: string
    score: number
}

export type CommandRequest =
    | { kind: "remember"; key: string; value: string; category: MemoryCategory; explicit: boolean }
    | { kind: "update"; key: string; value: string; category: MemoryCategory }
    | { kind: "forget"; target: string }
    | { kind: "reminder"; what?: string; when?: string }
    | { kind: "preference"; preference: "nickname" | "emoji"; value: string }

export interface Interpretation {
    intents: ScoredIntent[]
    entities: Entity[]
    sentiment: Sentiment
    negated: boolean
    confidence: number
    dialogueAct: DialogueAct
    questionType?: QuestionType
    commandRequests: CommandRequest[]
    origin: string
}

export const EMPTY_INTERPRETATION: Interpretation = {
    intents: [],
    entities: [],
    sentiment: "neutral",
    negated: false,
    confidence: 0,
    dialogueAct: "unknown",
    commandRequests: [],
    origin: "none",
}
