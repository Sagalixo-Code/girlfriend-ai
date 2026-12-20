import type { DialogueAct } from "../../domain/conversation/intent.js"
import type { NormalizedText } from "./normalizer.js"

export type ReplyKind = "yes" | "no" | "maybe" | "cancel" | "changed_mind" | "clarify" | "other"

const ordered: Array<[ReplyKind, RegExp]> = [
    ["clarify", /^(?:o que (?:voce )?(?:quer|quis) dizer|como assim|nao entendi|que isso|o que|oq|hein|hm+|quer dizer o que|do que (?:voce )?(?:ta|esta) falando|que|q)$/],
    ["changed_mind", /\b(?:mudei de ideia|mudei de opiniao|pensando bem|desisti|melhor nao|resolvi nao)\b/],
    ["cancel", /\b(?:cancela|cancelar|cancele|deixa pra la|deixa quieto|esquece isso|esquece|nao precisa|para|pare|abortar)\b/],
    ["maybe", /\b(?:talvez|sei la|nao sei|quem sabe|depois eu vejo|mais ou menos|acho que sim|acho que nao|pode ser|depende)\b/],
    ["no", /^(?:nao|n|nop|nope|nem|jamais|negativo|nao quero|nao pode|nao faz|de jeito nenhum)(?: nao)?$/],
    ["yes", /^(?:sim|s|claro|pode|pode sim|com certeza|aham|uhum|isso|isso mesmo|confirmo|confirmado|ok|blz|beleza|bora|faz|pode fazer|pode apagar|manda ver|ta bom|fechou|certo|yes|y|quero|pode ser sim|sim sim)$/],
]

export function classifyReply(text: NormalizedText): ReplyKind {
    if (!text.text || text.words.length > 7) return "other"
    for (const [kind, pattern] of ordered) {
        if (pattern.test(text.text)) return kind
    }
    return "other"
}

export function dialogueActForReply(kind: ReplyKind): DialogueAct | undefined {
    switch (kind) {
        case "yes":
            return "confirmation"
        case "no":
            return "denial"
        case "cancel":
        case "changed_mind":
            return "cancellation"
        case "clarify":
            return "clarification_request"
        case "maybe":
            return "uncertain"
        default:
            return undefined
    }
}
