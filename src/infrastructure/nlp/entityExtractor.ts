import type { Entity } from "../../domain/conversation/intent.js"
import { findWhenExpressions } from "./dateParser.js"
import { type NormalizedText, capitalize } from "./normalizer.js"

export interface EntityExtractor {
    extract(text: NormalizedText): Entity[]
}

const NOT_NAMES = new Set([
    "voce", "vc", "meus", "minha", "minhas", "meu", "amigos", "amigas", "gente", "ela", "ele", "eles", "elas", "tudo", "isso", "todos", "pessoal",
    "mais", "muito", "muita", "quem", "fome", "sono", "calma", "saudade", "saudades", "medo", "raiva", "ciume", "ciumes", "dor", "vontade", "certeza",
    "pressa", "preguica", "frio", "calor", "sede", "cuidado", "ninguem", "alguem", "sozinho", "sozinha", "voces", "nos", "mim", "ti", "algum", "alguma",
    "seu", "sua", "seus", "suas", "nada", "outro", "outra", "uns", "umas", "que", "quando", "como", "onde", "porque", "emily", "hoje", "amanha", "ontem", "agora", "segunda", "terca", "quarta", "quinta", "sexta", "sabado", "domingo", "oi", "ola", "bom", "boa",
])
const PLACES = new Set(["casa", "trabalho", "escola", "faculdade", "bar", "academia", "shopping", "praia", "balada", "mercado", "cinema", "restaurante", "parque", "igreja", "hospital", "servico", "trampo"])
const EVENTS = new Set(["festa", "aniversario", "reuniao", "prova", "show", "casamento", "jantar", "role", "viagem", "churrasco", "formatura", "consulta", "encontro", "jogo"])
const ACTIVITIES = new Set([
    "trabalhando", "estudando", "jogando", "treinando", "correndo", "cozinhando", "dormindo", "assistindo", "lendo", "dirigindo", "viajando",
    "trabalhar", "estudar", "jogar", "treinar", "correr", "cozinhar", "dormir", "assistir", "ler", "dirigir", "viajar",
])
const NOT_OBJECTS = new Set(["amor", "vida", "bem", "bb", "deus", "bebe", "anjo", "lindo", "linda", "ex", "nome", "apelido", "mae", "pai", "irmao", "irma", "amiga", "amigo", "namorada", "namorado", "tudo", "dia", "bom", "boa", "dia", "tempo"])
const ARTICLES = "(?:o |a |os |as |um |uma )?"

const PLACE_PREPOSITION = /^(?:em|na|no|nas|nos|para|pra|ate|de|da|do)$/

export class RuleBasedEntityExtractor implements EntityExtractor {
    extract(text: NormalizedText): Entity[] {
        const found = new Map<string, Entity>()
        const add = (entity: Entity) => {
            const key = `${entity.type}:${entity.value.toLowerCase()}`
            const existing = found.get(key)
            if (!existing || existing.confidence < entity.confidence) found.set(key, entity)
        }

        for (const match of text.folded.matchAll(new RegExp(`\\bcom ${ARTICLES}([\\p{L}]{3,})`, "giu"))) {
            const raw = match[1]
            const lower = raw.toLowerCase()
            if (this.isNotAPerson(lower)) continue
            add({ type: "person", value: capitalize(lower), role: "companion", confidence: raw[0] === raw[0].toUpperCase() ? 0.9 : 0.6 })
        }

        const tokens = text.folded.split(" ")
        tokens.forEach((token, index) => {
            const clean = token.replace(/[^\p{L}]/gu, "")
            if (clean.length < 3) return
            const lower = clean.toLowerCase()
            const capitalized = /^\p{Lu}\p{Ll}+$/u.test(clean)
            const previous = (tokens[index - 1] ?? "").toLowerCase().replace(/[^\p{L}]/gu, "")
            const sentenceStart = index === 0 || /[.!?]$/.test(tokens[index - 1] ?? "")

            if (capitalized && !sentenceStart && !this.isNotAPerson(lower)) {
                if (PLACE_PREPOSITION.test(previous)) add({ type: "place", value: capitalize(lower), role: "location", confidence: 0.7 })
                else add({ type: "person", value: capitalize(lower), confidence: 0.7 })
            }
            if (PLACES.has(lower)) add({ type: "place", value: lower, role: "location", confidence: 0.8 })
            if (EVENTS.has(lower)) add({ type: "event", value: lower, confidence: 0.8 })
            if (ACTIVITIES.has(lower)) add({ type: "activity", value: lower, confidence: 0.8 })
        })

        for (const match of text.text.matchAll(/\b(?:meu|minha|meus|minhas) ([a-z]{3,})/g)) {
            if (!NOT_OBJECTS.has(match[1]) && !EVENTS.has(match[1]) && !PLACES.has(match[1])) add({ type: "object", value: match[1], confidence: 0.6 })
        }

        for (const expression of findWhenExpressions(text.text)) add({ type: "date", value: expression, role: "time", confidence: 0.8 })

        return [...found.values()]
    }

    private isNotAPerson(lower: string): boolean {
        return NOT_NAMES.has(lower) || PLACES.has(lower) || EVENTS.has(lower) || ACTIVITIES.has(lower) || lower.length < 3
    }
}

export function looksLikeName(word: string): boolean {
    const w = word.toLowerCase()
    return /^[\p{L}]{3,}$/u.test(w) && /[aeiou]/.test(w) && !NOT_NAMES.has(w) && !PLACES.has(w) && !EVENTS.has(w) && !ACTIVITIES.has(w) && !/^(?:k+|ha+h[ah]*|rs+|sim|nao|talvez|tudo|nada|ok|blz|vish|puts|eita)$/.test(w)
}
