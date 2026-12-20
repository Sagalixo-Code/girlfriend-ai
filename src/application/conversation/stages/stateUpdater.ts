import { sameStats } from "../../../domain/character/mood.js"
import type { DomainEvent } from "../../../domain/events.js"
import type { EventBus } from "../../../shared/eventBus.js"
import type { Clock } from "../../../shared/clock.js"
import type { CommandHandler } from "../../commands/commandHandler.js"
import type { MemoryService } from "../../memory/memoryService.js"
import type { DialogueManager } from "../dialogueManager.js"
import type { Stage } from "../pipeline.js"
import type { TurnContext } from "../turnContext.js"
import type { Message } from "../../../domain/conversation/message.js"
import type { IdGenerator } from "../../../shared/clock.js"

export class StateUpdater implements Stage {
    readonly name = "StateUpdater"

    constructor(
        private readonly dialogue: DialogueManager,
        private readonly commands: CommandHandler,
        private readonly memory: MemoryService,
        private readonly bus: EventBus<DomainEvent>,
        private readonly clock: Clock,
        private readonly ids: IdGenerator
    ) {}

    async handle(ctx: TurnContext, next: () => Promise<void>) {
        const { session } = ctx
        const at = this.clock.now().toISOString()

        const { before, after, mood } = ctx.character
        if (!sameStats(before, after)) {
            const cause = ctx.handled ? `dialogue:${ctx.outcome?.kind}` : ctx.interpretation.intents.map((i) => i.name).join("+") || "message"
            this.bus.publish({ type: "stats.changed", at, before, after, cause })
        }
        if (mood !== session.mood) this.bus.publish({ type: "mood.changed", at, from: session.mood, to: mood })
        session.stats = after
        session.mood = mood

        if (ctx.closePending) this.dialogue.close(session, ctx.closePending)
        if (ctx.openPending) {
            const replaced = this.dialogue.open(session, ctx.openPending)
            if (replaced?.kind === "confirm_command") this.commands.cancel(replaced.commandId)
        }

        const { working } = session
        working.turn = ctx.turn
        working.lastUser = ctx.normalized.text
        working.repeats = ctx.repeats
        working.idle = 0
        if (ctx.askedTopic) working.asked.set(ctx.askedTopic, ctx.turn)
        if (ctx.recordPlan) working.plan = { turn: ctx.turn }
        if (ctx.clearPlan) working.plan = undefined
        working.remember(ctx.message)
        for (const line of ctx.response) {
            const reply: Message = { id: this.ids.next(), author: "emily", text: line, timestamp: this.clock.now() }
            working.remember(reply)
        }

        if (ctx.usedCallback) await this.memory.forget(ctx.usedCallback)
        for (const reminder of ctx.dueReminders) await this.memory.forget(reminder.id)

        await next()
    }
}
