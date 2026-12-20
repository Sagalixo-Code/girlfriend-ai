import type { Sentiment } from "../../domain/conversation/intent.js"
import { isNegatedAt } from "./negation.js"
import type { NormalizedText } from "./normalizer.js"

const POSITIVE = new Set(["amo", "adoro", "feliz", "otimo", "otima", "bom", "boa", "legal", "lindo", "linda", "maravilhosa", "perfeita", "obrigado", "obrigada", "bem", "saudade", "beijo", "abraco", "kkk", "haha", "curto", "animado", "tranquilo", "show"])
const NEGATIVE = new Set(["triste", "mal", "odeio", "raiva", "chato", "chata", "ruim", "cansado", "cansada", "estressado", "estressada", "ansioso", "ansiosa", "doente", "dor", "brigar", "terminar", "pessimo", "horrivel", "saco", "bravo", "brava", "decepcionado", "sozinho", "sozinha", "mentira", "traiu"])
const POSITIVE_EMOJI = /[❤💕🥰😘😍😊🤗💖]/u
const NEGATIVE_EMOJI = /[😭😡😤😢😞💔🤬]/u

export function analyzeSentiment(text: NormalizedText): Sentiment {
    let score = 0
    text.words.forEach((word, index) => {
        const flip = isNegatedAt(text.words, index) ? -1 : 1
        if (POSITIVE.has(word)) score += flip
        else if (NEGATIVE.has(word)) score -= flip
    })
    if (POSITIVE_EMOJI.test(text.original)) score += 1
    if (NEGATIVE_EMOJI.test(text.original)) score -= 1
    return score > 0 ? "positive" : score < 0 ? "negative" : "neutral"
}
