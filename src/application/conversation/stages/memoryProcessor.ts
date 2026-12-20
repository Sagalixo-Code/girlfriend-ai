import type { Entity } from "../../../domain/conversation/intent.js"
import { normalize } from "../../../infrastructure/nlp/normalizer.js"
import type { Logger } from "../../../shared/logger.js"
import type { ActionRouter } from "../../commands/actionRouter.js"
import type { MemoryService } from "../../memory/memoryService.js"
import type { Stage } from "../pipeline.js"
import type { TurnContext } from "../turnContext.js"

const THIRTY_MINUTES = 30 * 60_000

export class MemoryProcessor implements Stage {
    readonly name = "MemoryProcessor"

    constructor(
        private readonly memory: MemoryService,
        private readonly router: ActionRouter,
        private readonly logger: Logger
    ) {}

    async handle(ctx: TurnContext, next: () => Promise<void>) {
        try {
            await this.learnPeople(ctx)
            if (!ctx.handled) {
                await this.recordOuting(ctx)
                await this.runRequests(ctx)
            }
        } catch (error) {
            this.logger.error("memory processing failed", error)
        }
        await next()
    }

    private async learnPeople(ctx: TurnContext) {
        const people = ctx.entities.filter((e): e is Entity => e.type === "person" && e.confidence >= 0.6)
        for (const person of people) {
            const key = `person.${person.value}`
            const existing = await this.memory.get("relationship", key)
            const mentions = Number(existing?.metadata?.mentions ?? 0) + 1
            await this.memory.remember({
                category: "relationship",
                key,
                value: existing?.value ?? `pessoa que vc mencionou (${person.role === "companion" ? "estava com vc" : "citada"})`,
                confidence: Math.min(0.95, 0.5 + mentions * 0.1),
                source: { kind: "inferred", messageId: ctx.message.id },
                metadata: { mentions: String(mentions) },
            })
        }
        const latest = people.at(-1)
        if (latest) {
            await this.memory.remember({
                category: "working",
                key: "last_person",
                value: latest.value,
                confidence: 1,
                expiresAt: new Date(ctx.now.getTime() + THIRTY_MINUTES),
            })
            ctx.lastPerson = latest.value
        }
    }

    private async recordOuting(ctx: TurnContext) {
        if (!ctx.interpretation.intents.some((i) => i.name === "going_out")) return
        ctx.recordPlan = true
        await this.memory.remember({
            category: "episodic",
            key: "outing.last",
            value: ctx.message.text.trim().slice(0, 200),
            confidence: 0.8,
            source: { kind: "user_message", messageId: ctx.message.id },
            expiresAt: new Date(ctx.now.getTime() + 7 * 86_400_000),
        })
    }

    private async runRequests(ctx: TurnContext) {
        const request = ctx.interpretation.commandRequests[0]
        if (!request) return
        const routed = await this.router.route(request, { turn: ctx.turn, origin: ctx.interpretation.origin, messageId: ctx.message.id })
        ctx.outcome = routed.outcome
        ctx.openPending = routed.pending
        this.logger.debug(`request ${request.kind} -> ${routed.outcome.kind}`, { text: normalize(ctx.message.text) })
    }
}
