import type { MemoryCategory } from "../../domain/memory/memoryCategory.js"
import { type NormalizedText, normalize, slug } from "./normalizer.js"

export interface ParsedFact {
    key: string
    value: string
    category: MemoryCategory
}

const KEY_ALIASES: Record<string, string> = {
    aniversario: "birthday",
    niver: "birthday",
    nome: "name",
    "cor favorita": "favorite_color",
    "comida favorita": "favorite_food",
    "filme favorito": "favorite_movie",
    "musica favorita": "favorite_music",
    time: "team",
    cidade: "home",
    trabalho: "job",
    emprego: "job",
    profissao: "job",
    apelido: "nickname",
}

const IGNORED_OWNED_NOUNS = new Set(["amor", "vida", "bem", "bb", "lindo", "linda", "deus", "coracao"])
const QUESTION_WORDS = /^(?:quando|qual|quais|quem|onde|como|quanto|que|o que|por que)\b/
const LETTER = "\\p{L}"
const REST = "([^.,!?;]{1,100})"

const clean = (value: string) => value.replace(/\s+/g, " ").replace(/[\s.,!?;]+$/, "").trim()

export function canonicalKey(phrase: string): string {
    const normalized = normalize(phrase)
    return KEY_ALIASES[normalized] ?? slug(normalized, 4)
}

export function parseFact(text: NormalizedText | string): ParsedFact | undefined {
    const folded = typeof text === "string" ? text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() : text.folded
    const t = folded.replace(/^(?:emily|amor|oi|ola|ei)[, ]+/i, "")

    const name = t.match(new RegExp(`\\b(?:meu nome (?:e|eh)|me chamo|eu me chamo) (${LETTER}+)`, "iu"))
    if (name) return { key: "name", value: name[1], category: "semantic" }

    const home = t.match(new RegExp(`\\b(?:eu )?(?:moro|vivo) (?:em |na |no |numa |num )?${REST}`, "iu"))
    if (home) return { key: "home", value: clean(home[1]), category: "semantic" }

    const job = t.match(new RegExp(`\\beu trabalho ((?:como|na|no|em|de|para|pra|com) ${REST})`, "iu"))
    if (job) return { key: "job", value: clean(job[1]), category: "semantic" }

    const dislike = t.match(new RegExp(`\\beu (?:nao gosto d[eoa]s?|nao curto|odeio|detesto) ${REST}`, "iu"))
    if (dislike && !isAboutEmily(dislike[1])) return { key: `dislikes.${slug(dislike[1], 3)}`, value: clean(dislike[1]), category: "semantic" }

    const like = t.match(new RegExp(`\\beu (?:gosto d[eoa]s?|gosto|adoro|curto|amo) ${REST}`, "iu"))
    if (like && !isAboutEmily(like[1])) return { key: `likes.${slug(like[1], 3)}`, value: clean(like[1]), category: "semantic" }

    const owned = t.match(new RegExp(`\\b(?:meu|minha) ((?:${LETTER}+ ?){1,3}?) (?:e|eh|sao|era) ${REST}`, "iu"))
    if (owned) {
        const noun = clean(owned[1])
        const value = clean(owned[2])
        const firstWord = normalize(noun).split(" ")[0]
        if (!IGNORED_OWNED_NOUNS.has(firstWord) && !QUESTION_WORDS.test(normalize(value)) && !isAboutEmily(value)) {
            return { key: canonicalKey(noun), value, category: "semantic" }
        }
    }
    return undefined
}

const isAboutEmily = (value: string) => /^(?:voce|vc|ti|de voce|de vc|a voce)\b/.test(normalize(value))
