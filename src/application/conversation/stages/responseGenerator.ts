import type { PersonalityPolicy } from "../../../domain/character/personalityPolicy.js"
import type { AnswerTopic, IntentDefinition } from "../../../domain/conversation/intent.js"
import type { ActionOutcome } from "../../../domain/conversation/outcome.js"
import { renderOutcome, renderRecall } from "../../../content/outcomeResponses.js"
import * as book from "../../../content/phrasebook.js"
import { nextProfileQuestion } from "../../../content/profileQuestions.js"
import type { Picker } from "../../../shared/random.js"
import type { Stage } from "../pipeline.js"
import type { TurnContext } from "../turnContext.js"

const EMOJI = /\p{Extended_Pictographic}\uFE0F?/gu
const STRUCTURED: ReadonlySet<ActionOutcome["kind"]> = new Set(["needs_confirmation", "needs_information", "reask", "rejected", "failed"])

export class ResponseGenerator implements Stage {
    readonly name = "ResponseGenerator"
    private readonly byName: Map<string, IntentDefinition>

    constructor(
        catalog: readonly IntentDefinition[],
        private readonly policy: PersonalityPolicy,
        private readonly picker: Picker,
        private readonly pendingWindow: (turn: number) => { createdAtTurn: number; expiresAtTurn: number }
    ) {
        this.byName = new Map(catalog.map((d) => [d.name, d]))
    }

    async handle(ctx: TurnContext, next: () => Promise<void>) {
        const { parts, structured } = this.compose(ctx)
        const decorated = structured ? parts : this.decorate(ctx, parts)
        const lines = [...decorated.map((p) => (structured ? p : this.stylize(p))), ...this.followUps(ctx)]
        ctx.response = ctx.relationship.emojis ? lines : lines.map(stripEmoji)
        await next()
    }

    private compose(ctx: TurnContext): { parts: string[]; structured: boolean } {
        const { picker } = this
        const mood = ctx.character.mood
        const fill = (template: string) => this.fill(template, ctx)

        if (ctx.repeated) return { parts: [fill(picker.pick(book.REPEATING))], structured: false }

        const intents = ctx.interpretation.intents
        const outcome = ctx.outcome
        if (outcome && !(outcome.kind === "executed" && outcome.silent && intents.length)) {
            const pet = this.policy.petName(mood, ctx.relationship, picker, book.PETS)
            return { parts: renderOutcome(outcome, (l) => picker.pick(l), pet), structured: STRUCTURED.has(outcome.kind) }
        }

        if (ctx.recalled.length) {
            const pet = this.policy.petName(mood, ctx.relationship, picker, book.PETS)
            return { parts: [renderRecall(ctx.recalled, pet)], structured: false }
        }
        if (ctx.personalQuestion) return { parts: [fill(picker.pick(book.NO_MEMORY))], structured: false }

        if (intents.length) {
            const lines = intents.map((i) => {
                const definition = this.byName.get(i.name)!
                return picker.pick(this.usable(definition.moodReplies?.[mood] ?? definition.replies, ctx))
            })
            const parts = lines.join(" ").split("||").map(fill)
            if (intents.some((i) => i.name === "greeting") && ctx.callback) {
                parts.push(picker.pick(book.CALLBACK))
                ctx.usedCallback = ctx.callback.id
            }
            this.askFollowUp(ctx, parts)
            if (this.byName.get(intents[0].name)?.weak) this.nudge(ctx, parts)
            return { parts, structured: false }
        }

        const act = ctx.interpretation.dialogueAct
        if (act === "question" || ctx.normalized.isQuestionMark) return { parts: [fill(picker.pick(book.QUESTION))], structured: false }
        if (ctx.normalized.words.length > this.policy.longMessageWords) return { parts: ["nossa q textao, to lendo tudo viu... continua"], structured: false }
        const sentiment = ctx.interpretation.sentiment
        const pool = sentiment === "negative" ? book.SUPPORTIVE : sentiment === "positive" ? book.HAPPY_FOR_YOU : book.GENERIC[mood]
        const parts = [fill(picker.pick(pool))]
        this.nudge(ctx, parts)
        return { parts, structured: false }
    }

    private canAsk(ctx: TurnContext): boolean {
        return !ctx.openPending && ctx.session.dialogue.status === "idle"
    }

    private cooledDown(ctx: TurnContext, topic: string, turns: number): boolean {
        return ctx.turn - (ctx.session.working.asked.get(topic) ?? -99) >= turns
    }

    private open(ctx: TurnContext, topic: AnswerTopic, profileKey?: string) {
        ctx.openPending = { kind: "answer_question", topic, profileKey, ...this.pendingWindow(ctx.turn) }
        ctx.askedTopic = topic
    }

    private askFollowUp(ctx: TurnContext, parts: string[]) {
        const followUp = ctx.interpretation.intents.map((i) => this.byName.get(i.name)?.followUp).find(Boolean)
        if (!followUp || !this.canAsk(ctx)) return
        if (followUp.topic === "companion" && ctx.entities.some((e) => e.role === "companion")) return
        const requested = ctx.interpretation.intents.some((i) => i.name === "ask_me")
        if (!requested && (followUp.topic === "detail" || followUp.topic === "profile") && !this.cooledDown(ctx, followUp.topic, 4)) return
        if (followUp.chance !== undefined && !this.picker.chance(followUp.chance)) return

        if (followUp.topic === "profile") {
            const next = nextProfileQuestion(ctx.knownKeys)
            if (!next) {
                parts.push(this.picker.pick(book.NO_MORE_QUESTIONS))
                return
            }
            parts.push(next.question)
            this.open(ctx, "profile", next.key)
            return
        }
        const alreadyAsked = followUp.topic === "companion" ? parts.some((p) => p.includes("?")) : /\?+\s*\p{Extended_Pictographic}*\s*$/u.test(parts.at(-1) ?? "")
        if (!alreadyAsked) parts.push(followUp.question)
        this.open(ctx, followUp.topic)
    }

    private nudge(ctx: TurnContext, parts: string[]) {
        if (!this.canAsk(ctx) || !this.cooledDown(ctx, "profile", 6) || !this.picker.chance(0.3)) return
        const next = nextProfileQuestion(ctx.knownKeys)
        if (!next) return
        parts.push(`${this.picker.pick(book.PROFILE_LEAD)} ${next.question}`)
        this.open(ctx, "profile", next.key)
    }

    private usable(pool: readonly string[], ctx: TurnContext): readonly string[] {
        const needs = (t: string) => [...t.matchAll(/\{(like|home|job|comida)\}/g)].map((m) => m[1])
        const ok = pool.filter((t) => needs(t).every((k) => k in ctx.vars))
        return ok.length ? ok : pool.filter((t) => needs(t).length === 0)
    }

    private fill(template: string, ctx: TurnContext): string {
        const pet = this.policy.petName(ctx.character.mood, ctx.relationship, this.picker, book.PETS)
        return template
            .replace(/\{pet\}/g, pet)
            .replace(/\{name\}/g, ctx.relationship.userName)
            .replace(/\{greeting\}/g, greetingByTime(ctx.now))
            .replace(/\{person\}/g, ctx.lastPerson ?? "essa pessoa")
            .replace(/\{(like|home|job|comida)\}/g, (_m, key: string) => ctx.vars[key] ?? "")
    }

    private decorate(ctx: TurnContext, input: string[]): string[] {
        const parts = [...input]
        const { picker } = this
        const mood = ctx.character.mood
        const d = this.policy.decoration
        if (picker.chance(d.openerChance)) parts[0] = `${picker.pick(book.OPENERS[mood])} ${parts[0]}`
        if (picker.chance(d.closerChance)) parts[parts.length - 1] += ` ${this.fill(picker.pick(book.CLOSERS[mood]), ctx)}`
        if (!/\p{Extended_Pictographic}/u.test(parts.join("")) && picker.chance(d.emojiChance)) {
            parts[parts.length - 1] += ` ${picker.pick(book.EMOJIS[mood])}`
        }
        return parts
    }

    private stylize(text: string): string {
        let result = text
        if (this.picker.chance(this.policy.decoration.stretchChance)) {
            const extra = 1 + this.picker.int(3)
            result = result.replace(/^(\S*?)([aeiou])(\s|$)/i, (_m, start, vowel, end) => start + vowel.repeat(extra) + end)
        }
        return result.replace(/\.$/, "")
    }

    private followUps(ctx: TurnContext): string[] {
        const extra: string[] = []
        const { working } = ctx.session
        const hour = ctx.now.getHours()

        for (const reminder of ctx.dueReminders) extra.push(`ei, lembrete: ${reminder.value} ⏰`)

        if (working.plan && ctx.turn - working.plan.turn >= this.policy.outingFollowUpAfterTurns) {
            extra.push(
                ctx.lastPerson
                    ? `e ai, ja voltou do role? foi com o(a) ${ctx.lastPerson} mesmo ne? 👀`
                    : "e ai, ja voltou do role? me conta tudo, com quem vc foi? 👀"
            )
            ctx.clearPlan = true
        } else if (ctx.lastPerson && ctx.character.after.jealousy >= this.policy.jealousFollowUp.minJealousy && this.picker.chance(this.policy.jealousFollowUp.chance)) {
            extra.push(`e o(a) ${ctx.lastPerson} hein... to de olho`)
        } else if (hour < this.policy.lateNight.beforeHour && this.picker.chance(this.policy.lateNight.chance)) {
            extra.push("vc ta acordado essa hora?? com quem?? 👀")
        }
        return extra
    }
}

const stripEmoji = (line: string) => line.replace(EMOJI, "").replace(/\s+([.,!?])/g, "$1").replace(/\s{2,}/g, " ").trim()

export function greetingByTime(now: Date): string {
    const hour = now.getHours()
    return hour < 12 ? "bom dia" : hour < 18 ? "boa tarde" : "boa noite"
}
