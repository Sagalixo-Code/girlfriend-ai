import type { QuestionType } from "../../domain/conversation/intent.js"
import type { NormalizedText } from "./normalizer.js"

const PATTERNS: Array<[QuestionType, RegExp]> = [
    ["when", /^(?:e )?(?:quando|que horas|que dia|que data|ate quando|desde quando)\b/],
    ["why", /^(?:e )?(?:por que|porque|pq|por qual motivo|como assim)\b/],
    ["who", /^(?:e )?(?:quem|de quem|com quem)\b/],
    ["where", /^(?:e )?(?:onde|aonde|de onde|cade)\b/],
    ["how", /^(?:e )?(?:como|quanto|quantos|quantas)\b/],
    ["what", /^(?:e )?(?:o que|oque|oq|que|qual|quais|q)\b/],
]

export interface QuestionInfo {
    isQuestion: boolean
    type?: QuestionType
}

export function classifyQuestion(text: NormalizedText): QuestionInfo {
    for (const [type, pattern] of PATTERNS) {
        if (pattern.test(text.text)) return { isQuestion: true, type }
    }
    return { isQuestion: text.isQuestionMark }
}
