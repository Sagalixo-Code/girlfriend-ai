import { type StatEffects, applyEffects } from "../../../domain/character/mood.js"
import type { PersonalityPolicy } from "../../../domain/character/personalityPolicy.js"
import type { MemoryRecord } from "../../../domain/memory/memoryRecord.js"
import type { IntentDefinition } from "../../../domain/conversation/intent.js"
import type { MemoryService } from "../../memory/memoryService.js"
import type { Stage } from "../pipeline.js"
import type { TurnContext } from "../turnContext.js"

const FIRST_PERSON = /\b(?:eu|meu|minha|meus|minhas|moro|trabalho|gosto|odeio|nasci|sou|chamo)\b/

export class ContextResolver implements Stage {
    readonly name = "ContextResolver"
    private readonly byName: Map<string, IntentDefinition>

    constructor(
        catalog: readonly IntentDefinition[],
        private readonly memory: MemoryService,
        private readonly policy: PersonalityPolicy
    ) {
        this.byName = new Map(catalog.map((d) => [d.name, d]))
    }

    async handle(ctx: TurnContext, next: () => Promise<void>) {
        const { working } = ctx.session

        ctx.relationship = await this.memory.relationship(ctx.relationship.userName)
        ctx.lastPerson = (await this.memory.get("working", "last_person"))?.value
        ctx.dueReminders = await this.memory.dueReminders()

        const semantic = await this.memory.list({ category: "semantic" })
        ctx.knownKeys = new Set(semantic.map((r) => r.key))
        ctx.vars = this.variables(semantic)
        ctx.callback = (await this.memory.list({ category: "episodic", keyPrefix: "topic.reason" }))[0]

        ctx.repeats = ctx.normalized.text === working.lastUser ? working.repeats + 1 : 0
        ctx.repeated = !ctx.handled && ctx.repeats >= this.policy.repeatsBeforeComplaint

        ctx.related = await this.memory.findRelated(ctx.entities)

        const isQuestion = ctx.interpretation.dialogueAct === "question"
        ctx.personalQuestion = isQuestion && FIRST_PERSON.test(ctx.normalized.text)
        if (isQuestion && (ctx.personalQuestion || ctx.related.length)) {
            ctx.recalled = ctx.related.length && !ctx.personalQuestion ? ctx.related.slice(0, 2) : await this.memory.search(ctx.message.text)
        }

        ctx.character = this.appraise(ctx)
        await next()
    }

    private variables(semantic: MemoryRecord[]): Record<string, string> {
        const latest = (records: MemoryRecord[]) => [...records].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.value
        const vars: Record<string, string | undefined> = {
            like: latest(semantic.filter((r) => r.key.startsWith("likes."))),
            home: semantic.find((r) => r.key === "home")?.value,
            job: semantic.find((r) => r.key === "job")?.value,
            comida: semantic.find((r) => r.key === "comida_favorita")?.value,
        }
        return Object.fromEntries(Object.entries(vars).filter((e): e is [string, string] => !!e[1]))
    }

    private appraise(ctx: TurnContext): TurnContext["character"] {
        const before = ctx.session.stats
        if (ctx.repeated) return { before, after: before, mood: this.policy.moodOf(before) }

        let after = this.policy.decay(before)
        const effects: StatEffects[] = ctx.interpretation.intents.map((i) => this.byName.get(i.name)?.effects ?? {})
        for (const e of [...effects, ctx.extraEffects]) after = applyEffects(after, e)
        return { before, after, mood: this.policy.moodOf(after) }
    }
}
