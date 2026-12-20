import { type CommandRequest, type DialogueAct, type Entity, type EntityType, type Interpretation, type QuestionType, type Sentiment } from "../../../domain/conversation/intent.js"
import { isMemoryCategory } from "../../../domain/memory/memoryCategory.js"

const SENTIMENTS: Sentiment[] = ["positive", "neutral", "negative"]
const ACTS: DialogueAct[] = ["greeting", "farewell", "question", "statement", "request", "thanks", "confirmation", "denial", "cancellation", "clarification_request", "uncertain", "unknown"]
const QUESTIONS: QuestionType[] = ["who", "what", "where", "when", "why", "how"]
const ENTITY_TYPES: EntityType[] = ["person", "place", "date", "object", "event", "activity"]

export class InvalidInterpretationError extends Error {}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
const str = (v: unknown, max = 200): string | undefined => (typeof v === "string" && v.trim() && v.length <= max ? v.trim() : undefined)

export function extractJsonObject(text: string): unknown {
    const start = text.indexOf("{")
    if (start < 0) throw new InvalidInterpretationError("no JSON object in model output")
    let depth = 0
    let inString = false
    for (let i = start; i < text.length; i++) {
        const ch = text[i]
        if (inString) {
            if (ch === "\\") i++
            else if (ch === '"') inString = false
        } else if (ch === '"') inString = true
        else if (ch === "{") depth++
        else if (ch === "}" && --depth === 0) {
            try {
                return JSON.parse(text.slice(start, i + 1))
            } catch {
                throw new InvalidInterpretationError("model output is not valid JSON")
            }
        }
    }
    throw new InvalidInterpretationError("unterminated JSON object in model output")
}

function validateCommand(raw: unknown): CommandRequest | undefined {
    if (!isRecord(raw)) return undefined
    switch (raw.kind) {
        case "remember":
        case "update": {
            const key = str(raw.key, 80)
            const value = str(raw.value, 500)
            const category = isMemoryCategory(raw.category) && raw.category !== "working" ? raw.category : "semantic"
            if (!key || !value) return undefined
            return raw.kind === "remember" ? { kind: "remember", key, value, category, explicit: false } : { kind: "update", key, value, category }
        }
        case "forget": {
            const target = str(raw.target)
            return target ? { kind: "forget", target } : undefined
        }
        case "reminder":
            return { kind: "reminder", what: str(raw.what), when: str(raw.when) }
        case "preference": {
            const value = str(raw.value, 40)
            return (raw.preference === "nickname" || raw.preference === "emoji") && value ? { kind: "preference", preference: raw.preference, value } : undefined
        }
        default:
            return undefined
    }
}

export function validateInterpretation(raw: unknown, knownIntents: ReadonlySet<string>, origin = "llm"): Interpretation {
    if (!isRecord(raw)) throw new InvalidInterpretationError("interpretation must be an object")

    const intents = (Array.isArray(raw.intents) ? raw.intents : [])
        .map((i) => (typeof i === "string" ? i : isRecord(i) ? i.name : undefined))
        .filter((name): name is string => typeof name === "string" && knownIntents.has(name))
        .slice(0, 2)
        .map((name, index) => ({ name, score: index === 0 ? 2 : 1 }))

    const entities: Entity[] = (Array.isArray(raw.entities) ? raw.entities : [])
        .filter(isRecord)
        .flatMap((e) => {
            const value = str(e.value, 80)
            return value && ENTITY_TYPES.includes(e.type as EntityType) ? [{ type: e.type as EntityType, value, confidence: 0.6 }] : []
        })
        .slice(0, 10)

    const confidence = typeof raw.confidence === "number" && Number.isFinite(raw.confidence) ? Math.max(0, Math.min(1, raw.confidence)) : 0.5

    return {
        intents,
        entities,
        sentiment: SENTIMENTS.includes(raw.sentiment as Sentiment) ? (raw.sentiment as Sentiment) : "neutral",
        negated: raw.negated === true,
        confidence,
        dialogueAct: ACTS.includes(raw.dialogueAct as DialogueAct) ? (raw.dialogueAct as DialogueAct) : "unknown",
        questionType: QUESTIONS.includes(raw.questionType as QuestionType) ? (raw.questionType as QuestionType) : undefined,
        commandRequests: (Array.isArray(raw.commands) ? raw.commands : []).map(validateCommand).filter((c): c is CommandRequest => !!c).slice(0, 3),
        origin,
    }
}
