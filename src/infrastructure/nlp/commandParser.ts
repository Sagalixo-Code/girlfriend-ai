import type { CommandRequest } from "../../domain/conversation/intent.js"
import { stripWhenExpressions, findWhenExpressions } from "./dateParser.js"
import { parseFact } from "./factParser.js"
import { isNegatedAt } from "./negation.js"
import { type NormalizedText, slug } from "./normalizer.js"

const LETTER = "\\p{L}"

function negatedVerb(text: NormalizedText, verbPattern: RegExp): boolean {
    const idx = text.words.findIndex((w) => verbPattern.test(w))
    return idx >= 0 && isNegatedAt(text.words, idx, 2)
}

export function parseCommandRequests(text: NormalizedText, opts: { isQuestion: boolean }): CommandRequest[] {
    const requests: CommandRequest[] = []
    const t = text.folded
    const n = text.text

    const nickname = t.match(new RegExp(`\\b(?:me chama(?:r)? de|pode me chamar de|quero que (?:voce )?me chame de|meu apelido (?:e|eh)) (${LETTER}+)`, "iu"))
    if (nickname && !negatedVerb(text, /^cham/)) requests.push({ kind: "preference", preference: "nickname", value: nickname[1] })

    if (/\b(?:para|pare) de usar emojis?\b|\bsem emojis?\b|\bnao (?:usa|use) (?:mais )?emojis?\b/.test(n)) {
        requests.push({ kind: "preference", preference: "emoji", value: "off" })
    } else if (/\b(?:usa|use|pode usar|volta a usar) (?:mais )?emojis?\b/.test(n) && !negatedVerb(text, /^us[ae]$/)) {
        requests.push({ kind: "preference", preference: "emoji", value: "on" })
    }

    const reminder = n.match(/\bme (?:lembra|lembre|avisa|avise)\b(?: de| para| pra| que)? ?(.*)$/)
    if (reminder) {
        const rest = reminder[1]
        const when = findWhenExpressions(rest).join(" ")
        const what = stripWhenExpressions(rest).replace(/^(?:de|que|para|pra) /, "").trim()
        requests.push({ kind: "reminder", what: what || undefined, when: when || undefined })
    }

    const forget = n.match(/\b(?:esquece|esqueca|apaga|apague|deleta|delete|remove|remova|limpa)\b(?: isso| tudo)?(?: que| sobre| de que| o que| a| o)? ?(.*)$/)
    if (forget && !negatedVerb(text, /^(?:esquece|esqueca|apaga|apague|deleta|delete|remove|remova|limpa)$/)) {
        requests.push({ kind: "forget", target: forget[1].trim() })
    }

    const correction = t.match(/^(?:na verdade|corrigindo|errei|erro meu|o certo (?:e|eh)|agora)[, ]+(.+)$/i)
    if (correction) {
        const fact = parseFact(correction[1])
        if (fact) requests.push({ kind: "update", key: fact.key, value: fact.value, category: fact.category })
    }

    if (!requests.some((r) => r.kind === "update" || r.kind === "forget")) {
        const remember =
            t.match(/^(?:emily[, ]+)?(?:lembra|lembre|anota|anote|guarda|guarde|memoriza|memorize)(?: ai| isso| disso)?(?: que| q| de que)?[, ]+(.+)$/i) ??
            t.match(/^(?:emily[, ]+)?(?:nao esquece|nao esqueca) (?:que|q|de que) (.+)$/i)
        const needsThat = /^(?:emily[, ]+)?(?:lembra|lembre)\b/i.test(t) && !/^(?:emily[, ]+)?(?:lembra|lembre)(?: ai| isso| disso)? ?(?:que|q|de que)\b/i.test(t)
        if (remember && !needsThat && !opts.isQuestion) {
            const fact = parseFact(remember[1])
            requests.push(
                fact
                    ? { kind: "remember", key: fact.key, value: fact.value, category: fact.category, explicit: true }
                    : { kind: "remember", key: `note.${slug(remember[1], 5)}`, value: remember[1].replace(/[\s.!]+$/, ""), category: "semantic", explicit: true }
            )
        }
    }

    if (!requests.length && !opts.isQuestion) {
        const fact = parseFact(text)
        if (fact) requests.push({ kind: "remember", key: fact.key, value: fact.value, category: fact.category, explicit: false })
    }

    return requests
}
