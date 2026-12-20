import type { PendingAction } from "../../../domain/conversation/dialogueState.js"
import type { Entity } from "../../../domain/conversation/intent.js"
import { analyzeSentiment } from "../../../infrastructure/nlp/sentiment.js"
import type { MemoryService } from "../../memory/memoryService.js"
import type { ActionOutcome } from "../../../domain/conversation/outcome.js"
import type { EntityExtractor } from "../../../infrastructure/nlp/entityExtractor.js"
import { looksLikeName } from "../../../infrastructure/nlp/entityExtractor.js"
import { findWhenExpressions } from "../../../infrastructure/nlp/dateParser.js"
import { capitalize } from "../../../infrastructure/nlp/normalizer.js"
import { classifyReply } from "../../../infrastructure/nlp/replyClassifier.js"
import type { ActionRouter } from "../../commands/actionRouter.js"
import type { CommandFactory } from "../../commands/commandFactory.js"
import type { CommandHandler } from "../../commands/commandHandler.js"
import type { DialogueManager } from "../dialogueManager.js"
import type { Stage } from "../pipeline.js"
import type { TurnContext } from "../turnContext.js"

export class DialogueResolver implements Stage {
    readonly name = "DialogueResolver"

    constructor(
        private readonly dialogue: DialogueManager,
        private readonly commands: CommandHandler,
        private readonly factory: CommandFactory,
        private readonly router: ActionRouter,
        private readonly extractor: EntityExtractor,
        private readonly memory: MemoryService
    ) {}

    async handle(ctx: TurnContext, next: () => Promise<void>) {
        const stale = this.dialogue.stale(ctx.session, ctx.turn)
        if (stale) {
            if (stale.kind === "confirm_command") this.commands.cancel(stale.commandId)
            ctx.closePending = "expire"
        }
        const pending = stale ? undefined : ctx.session.dialogue.pending
        if (pending) await this.resolve(ctx, pending)
        await next()
    }

    private async resolve(ctx: TurnContext, pending: PendingAction) {
        const reply = classifyReply(ctx.normalized)
        const reask = (because: "maybe" | "clarify" | "unclear"): ActionOutcome => ({ kind: "reask", because, pending })
        const handle = (outcome: ActionOutcome, close?: TurnContext["closePending"]) => {
            ctx.handled = true
            ctx.outcome = outcome
            ctx.closePending = close
        }

        if (reply === "clarify") return handle(reask("clarify"))

        switch (pending.kind) {
            case "confirm_command": {
                if (reply === "yes") {
                    const result = await this.commands.confirm(pending.commandId)
                    const outcome: ActionOutcome =
                        result.status === "executed" ? { kind: "executed", summary: result.summary, silent: false } :
                        result.status === "rejected" ? { kind: "rejected", reason: result.reason } :
                        { kind: "failed", reason: "unexpected" }
                    return handle(outcome, "resolve")
                }
                if (reply === "no" || reply === "cancel" || reply === "changed_mind") {
                    this.commands.cancel(pending.commandId)
                    return handle({ kind: "cancelled", target: "command", summary: pending.summary }, "cancel")
                }
                if (reply === "maybe") return handle(reask("maybe"))
                return
            }

            case "answer_question": {
                if (reply === "cancel" || reply === "changed_mind") return handle({ kind: "cancelled", target: "question" }, "cancel")
                if (pending.topic === "companion") {
                    if (reply === "maybe") return handle(reask("maybe"))
                    const people = this.companions(ctx)
                    if (people) {
                        ctx.entities = people.map((value): Entity => ({ type: "person", value, role: "companion", confidence: 0.8 }))
                        ctx.extraEffects = people.length ? { jealousy: 8 } : { jealousy: -12 }
                        return handle({ kind: "companion", people }, "resolve")
                    }
                    return
                }
                if (reply === "maybe" || reply === "no") return handle({ kind: "skipped" }, "resolve")
                if (ctx.normalized.isQuestionMark || reply !== "other") return
                const words = ctx.normalized.words.length

                if (pending.topic === "profile" && pending.profileKey) {
                    if (words > 8) return
                    const value = this.cleanAnswer(ctx.normalized.folded)
                    if (!value) return
                    await this.memory.remember({ category: "semantic", key: pending.profileKey, value, confidence: 0.8, source: { kind: "user_message", messageId: ctx.message.id } })
                    ctx.extraEffects = { affection: 3 }
                    return handle({ kind: "learned", key: pending.profileKey, value }, "resolve")
                }

                if (words < 3) return
                if (pending.topic === "reason") {
                    await this.memory.remember({
                        category: "episodic",
                        key: "topic.reason",
                        value: ctx.message.text.trim().slice(0, 200),
                        confidence: 0.8,
                        source: { kind: "user_message", messageId: ctx.message.id },
                        expiresAt: new Date(ctx.now.getTime() + 3 * 86_400_000),
                    })
                }
                ctx.extraEffects = { affection: 3 }
                return handle({ kind: "acknowledged", sentiment: analyzeSentiment(ctx.normalized) }, "resolve")
            }

            case "collect_information": {
                if (reply === "no" || reply === "cancel" || reply === "changed_mind") return handle({ kind: "cancelled", target: "draft" }, "cancel")
                if (reply === "maybe") return handle(reask("maybe"))

                const words = ctx.normalized.words.length
                const hasWhen = findWhenExpressions(ctx.normalized.text).length > 0
                if (pending.missing === "when" && !hasWhen) {
                    if (words <= 6) return handle({ kind: "needs_information", missing: "when", unclear: true, what: pending.draft.request.what })
                    return
                }
                if (pending.missing === "what" && words > 12) return

                const request = this.factory.completeDraft(pending.draft, ctx.message.text, pending.missing)
                const routed = await this.router.route(request, { turn: ctx.turn, origin: "rule", messageId: ctx.message.id })
                ctx.openPending = routed.pending
                return handle(routed.outcome, "resolve")
            }
        }
    }

    private cleanAnswer(folded: string): string {
        return folded
            .replace(/[.!]+$/, "")
            .replace(/^(?:(?:acho que|eh|e|meu|minha|a|o|gosto d[eoa]s?|eu gosto d[eoa]s?|eu amo|amo|torco (?:pro|pra|para o|para a)) )+/i, "")
            .trim()
    }

    private companions(ctx: TurnContext): string[] | undefined {
        const text = ctx.normalized.text
        if (/\b(?:ninguem|sozinh[oa]|so eu|nenhum[a]?)\b/.test(text)) return []
        const people = this.extractor.extract(ctx.normalized).filter((e) => e.type === "person").map((e) => e.value)
        if (people.length) return people
        const words = ctx.normalized.words
        if (words.length === 1 && looksLikeName(words[0]) && classifyReply(ctx.normalized) === "other") return [capitalize(words[0])]
        return undefined
    }
}
