import type { CommandSummary } from "../domain/conversation/commandSummary.js"
import type { PendingAction } from "../domain/conversation/dialogueState.js"
import type { ActionOutcome } from "../domain/conversation/outcome.js"
import { describeFact } from "./facts.js"
import { ACKNOWLEDGE, LEARNED, SKIPPED } from "./phrasebook.js"

type Pick = (list: readonly string[]) => string

const facts = (items: Array<{ key: string; value: string }>) => items.map((i) => describeFact(i.key, i.value)).join(" / ")

function confirmation(s: CommandSummary): string {
    switch (s.type) {
        case "remember":
        case "update_memory": {
            const next = describeFact(s.key ?? "", s.value ?? "")
            if (s.previousValue !== undefined) return `antes eu sabia q ${describeFact(s.key ?? "", s.previousValue)}. agora: ${next}. troco? (sim/nao)`
            return `entendi certo q ${next}? posso guardar? (sim/nao)`
        }
        case "delete_memory":
            return `quer mesmo q eu esqueca isso? ${facts(s.items ?? [])} (sim/nao)`
        case "set_preference":
            if (s.preference === "nickname") return `quer q eu te chame de ${s.value}? (sim/nao)`
            return s.value === "off" ? "quer q eu pare de usar emoji? (sim/nao)" : "quer q eu volte a usar emoji? (sim/nao)"
        case "create_reminder":
            return `crio um lembrete: ${s.what} (${s.when})? (sim/nao)`
    }
}

function executed(s: CommandSummary, pick: Pick, pet: string): string {
    switch (s.type) {
        case "remember":
            return pick([`anotado ${pet}, vou lembrar q ${describeFact(s.key ?? "", s.value ?? "")}`, `guardei aqui: ${describeFact(s.key ?? "", s.value ?? "")} 💭`])
        case "update_memory":
            return `corrigido! agora eu sei q ${describeFact(s.key ?? "", s.value ?? "")}`
        case "delete_memory":
            return `pronto, apaguei da minha cabeca: ${facts(s.items ?? [])}`
        case "create_reminder":
            return `combinado! te lembro de ${s.what} (${s.when}) ⏰`
        case "set_preference":
            if (s.preference === "nickname") return `ta bom, agora vc eh ${s.value} pra mim 🥰`
            return s.value === "off" ? "ta bom, sem emoji daqui pra frente" : "oba, voltei com os emojis 😘"
    }
}

function question(pending: PendingAction): string {
    switch (pending.kind) {
        case "confirm_command":
            return confirmation(pending.summary)
        case "collect_information":
            return pending.missing === "when" ? "quando eu te lembro?" : "te lembro de q?"
        case "answer_question":
            return pending.topic === "companion" ? "com quem vc vai, hein?" : "to esperando sua resposta 🥺"
    }
}

const REJECTIONS: Record<string, string> = {
    nothing_found: "hmm, nao lembro de nada sobre isso",
    empty_target: "esquecer o q? me fala",
    past: "esse horario ja passou, ne? me fala outro",
    unknown_command: "ih, eu ja tinha esquecido do q a gente tava falando",
}

export function renderOutcome(outcome: ActionOutcome, pick: Pick, pet: string): string[] {
    switch (outcome.kind) {
        case "executed":
            return [executed(outcome.summary, pick, pet)]
        case "needs_confirmation":
            return [confirmation(outcome.summary)]
        case "needs_information":
            if (outcome.missing === "what") return ["te lembro de q?"]
            return [outcome.unclear ? 'nao entendi o horario... me fala tipo "amanha as 8" ou "daqui a 2 horas"' : `quando eu te lembro${outcome.what ? ` de ${outcome.what}` : ""}?`]
        case "cancelled":
            return [outcome.target === "command" ? pick(["tudo bem, nao fiz nada", "ta bom, deixei pra la"]) : "ta bom, esquece entao"]
        case "rejected":
            return [REJECTIONS[outcome.reason] ?? "nao consegui guardar isso, desculpa 🥺"]
        case "failed":
            return ["deu ruim aqui e nao consegui. tenta de novo?"]
        case "reask": {
            const lead = outcome.because === "maybe" ? "preciso de uma resposta de verdade " : outcome.because === "clarify" ? "eu perguntei: " : ""
            return [`${lead}${question(outcome.pending)}`.trim()]
        }
        case "acknowledged":
            return [pick(ACKNOWLEDGE[outcome.sentiment]).replace(/\{pet\}/g, pet)]
        case "learned":
            return [pick(LEARNED).replace("{fact}", describeFact(outcome.key, outcome.value))]
        case "skipped":
            return [pick(SKIPPED).replace(/\{pet\}/g, pet)]
        case "companion":
            return outcome.people.length
                ? [pick([`${outcome.people.join(" e ")}?? hmm... vou ficar de olho 👀`, `ah, com ${outcome.people.join(" e ")}... ta bom, mas me manda msg`])]
                : [pick(["sozinho? hmm, ta bom, confio em vc", "so vc mesmo? entao ta, mas me manda msg"])]
    }
}

export function renderRecall(records: Array<{ key: string; value: string }>, pet: string): string {
    const text = records.map((r) => describeFact(r.key, r.value)).join(" e ")
    return `${text}, eu nunca esqueco ${pet}`
}
