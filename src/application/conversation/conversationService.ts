import { applyEffects, sameStats } from "../../domain/character/mood.js"
import type { PersonalityPolicy } from "../../domain/character/personalityPolicy.js"
import type { Mood, CharacterStats } from "../../domain/character/mood.js"
import type { DialogueStatus } from "../../domain/conversation/dialogueState.js"
import type { DomainEvent } from "../../domain/events.js"
import { createMessage } from "../../domain/conversation/message.js"
import type { MemoryRecord } from "../../domain/memory/memoryRecord.js"
import { ERROR_LINE, IDLE_LINES } from "../../content/phrasebook.js"
import type { Clock, IdGenerator } from "../../shared/clock.js"
import type { EventBus } from "../../shared/eventBus.js"
import type { Logger } from "../../shared/logger.js"
import type { MemoryService } from "../memory/memoryService.js"
import type { Pipeline } from "./pipeline.js"
import type { Session } from "./session.js"
import { createTurnContext } from "./turnContext.js"

export interface ConversationDeps {
    pipeline: Pipeline
    session: Session
    policy: PersonalityPolicy
    memory: MemoryService
    bus: EventBus<DomainEvent>
    clock: Clock
    ids: IdGenerator
    logger: Logger
    defaultUserName: string
}

export interface StatusSnapshot {
    mood: Mood
    stats: CharacterStats
    dialogue: DialogueStatus
}

export class ConversationService {
    private queue: Promise<unknown> = Promise.resolve()

    constructor(private readonly deps: ConversationDeps) {}

    handle(text: string): Promise<string[]> {
        return this.serialize(() => this.process(text))
    }

    idleNudge(): Promise<string> {
        return this.serialize(async () => {
            const { session, policy, bus, clock } = this.deps
            const line = IDLE_LINES[Math.min(session.working.idle, IDLE_LINES.length - 1)]
            session.working.idle++
            const before = session.stats
            const after = applyEffects(before, policy.idleEffects)
            const mood = policy.moodOf(after)
            const at = clock.now().toISOString()
            if (!sameStats(before, after)) bus.publish({ type: "stats.changed", at, before, after, cause: "idle" })
            if (mood !== session.mood) bus.publish({ type: "mood.changed", at, from: session.mood, to: mood })
            session.stats = after
            session.mood = mood
            return line
        })
    }

    status(): StatusSnapshot {
        const { session } = this.deps
        return { mood: session.mood, stats: session.stats, dialogue: session.dialogue.status }
    }

    async memories(): Promise<MemoryRecord[]> {
        return (await this.deps.memory.list()).filter((r) => r.category !== "working")
    }

    private async process(text: string): Promise<string[]> {
        const { session, clock, ids, memory, logger, defaultUserName, pipeline } = this.deps
        const now = clock.now()
        const message = createMessage("user", text, now, ids)
        const ctx = createTurnContext(message, session, now, { userName: defaultUserName, emojis: true })
        try {
            await memory.purgeExpired()
            await pipeline.run(ctx)
            return ctx.response.length ? ctx.response : [ERROR_LINE]
        } catch (error) {
            logger.error("turn failed", error)
            return [ERROR_LINE]
        }
    }

    private serialize<T>(task: () => Promise<T>): Promise<T> {
        const run = this.queue.then(task, task)
        this.queue = run.catch(() => undefined)
        return run
    }
}
