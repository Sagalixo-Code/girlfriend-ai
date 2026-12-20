import type { DialogueAct, Interpretation, IntentDefinition, ScoredIntent } from "../../../domain/conversation/intent.js"
import { parseCommandRequests } from "../../nlp/commandParser.js"
import { NEGATORS, hasNegation, isNegatedAt } from "../../nlp/negation.js"
import { levenshtein, normalize, squash } from "../../nlp/normalizer.js"
import { classifyQuestion } from "../../nlp/questionClassifier.js"
import { analyzeSentiment } from "../../nlp/sentiment.js"
import type { ClassificationInput, IntentClassifier } from "./intentClassifier.js"

interface Keyword {
    words: string[]
}

const prepareKeywords = (definition: IntentDefinition): Keyword[] =>
    definition.keywords.map((k) => ({ words: normalize(k).split(" ").map(squash) }))

const ACT_BY_INTENT: Record<string, DialogueAct> = {
    greeting: "greeting",
    sleep: "farewell",
    thanks: "thanks",
    yes: "confirmation",
    no: "denial",
    help: "request",
    come: "request",
    photo: "request",
    call: "request",
}

export class RuleBasedIntentClassifier implements IntentClassifier {
    readonly name = "rule"
    private readonly keywords: Map<string, Keyword[]>
    private readonly byName: Map<string, IntentDefinition>

    constructor(private readonly catalog: readonly IntentDefinition[]) {
        this.keywords = new Map(catalog.map((d) => [d.name, prepareKeywords(d)]))
        this.byName = new Map(catalog.map((d) => [d.name, d]))
    }

    async classify({ text }: ClassificationInput): Promise<Interpretation> {
        const question = classifyQuestion(text)
        const scored = this.score(text.words)
        const intents = this.pickIntents(scored)
        const commandRequests = parseCommandRequests(text, { isQuestion: question.isQuestion })
        const negated = hasNegation(text.words)

        const primary = intents[0]
        const confidence = commandRequests.length ? 0.9 : primary ? 1 - Math.exp(-primary.score) : 0.2

        return {
            intents,
            entities: [],
            sentiment: analyzeSentiment(text),
            negated,
            confidence,
            dialogueAct: this.dialogueAct(intents, commandRequests, question.isQuestion, text.words.length),
            questionType: question.type,
            commandRequests,
            origin: this.name,
        }
    }

    private dialogueAct(intents: ScoredIntent[], commands: Interpretation["commandRequests"], isQuestion: boolean, wordCount: number): DialogueAct {
        if (commands.some((c) => c.kind !== "remember")) return "request"
        if (isQuestion) return "question"
        const fromIntent = intents[0] && ACT_BY_INTENT[intents[0].name]
        if (fromIntent) return fromIntent
        return wordCount === 0 ? "unknown" : "statement"
    }

    private score(words: string[]): Map<string, number> {
        const scores = new Map<string, number>()
        const add = (name: string, value: number) => scores.set(name, (scores.get(name) ?? 0) + value)
        const negatedScores = new Map<string, number>()

        for (const definition of this.catalog) {
            for (const keyword of this.keywords.get(definition.name) ?? []) {
                const isNegation = NEGATORS.has(keyword.words[0])
                const ignoreNegation = isNegation || definition.weak
                const matches = this.findMatches(keyword.words, words, definition)
                for (const { start, value } of matches) {
                    if (!ignoreNegation && isNegatedAt(words, start)) negatedScores.set(definition.name, (negatedScores.get(definition.name) ?? 0) + value)
                    else add(definition.name, value)
                }
            }
        }

        for (const [name, value] of negatedScores) {
            const flipTo = this.byName.get(name)?.negatedAs
            if (flipTo) add(flipTo, value)
        }
        return scores
    }

    private findMatches(keyword: string[], words: string[], definition: IntentDefinition): Array<{ start: number; value: number }> {
        const out: Array<{ start: number; value: number }> = []
        if (keyword.length > 1) {
            for (let i = 0; i + keyword.length <= words.length; i++) {
                if (keyword.every((k, j) => words[i + j] === k)) out.push({ start: i, value: keyword.length * definition.weight })
            }
            return out
        }
        const kw = keyword[0]
        words.forEach((word, i) => {
            if (word === kw) out.push({ start: i, value: definition.weight })
            else if (kw.length >= 5 && levenshtein(word, kw) <= (kw.length >= 8 ? 2 : 1)) out.push({ start: i, value: definition.weight * 0.7 })
        })
        return out
    }

    private pickIntents(scores: Map<string, number>): ScoredIntent[] {
        const ranked = [...scores.entries()]
            .filter(([, score]) => score > 0)
            .map(([name, score]) => ({ name, score }))
            .sort((a, b) => b.score - a.score)
        if (!ranked.length) return []

        const primary = ranked[0]
        const primaryDefinition = this.byName.get(primary.name)!
        const result = [primary]
        const secondary = ranked.find((entry) => {
            const definition = this.byName.get(entry.name)!
            return entry.name !== primary.name && !definition.weak && !primaryDefinition.suppresses?.includes(entry.name) && entry.score >= 1 && entry.score >= primary.score * 0.35
        })
        if (secondary) result.push(secondary)
        return result.sort((a, b) => Number(b.name === "greeting") - Number(a.name === "greeting"))
    }
}
