import { RELATIONSHIP_KEYS } from "../../domain/character/relationship.js"
import type { CommandSummary, CommandType } from "../../domain/conversation/commandSummary.js"
import type { MemoryCategory } from "../../domain/memory/memoryCategory.js"
import { createMemoryRecord, validateMemory } from "../../domain/memory/memoryRecord.js"
import { normalize, slug } from "../../infrastructure/nlp/normalizer.js"
import type { MemorySource } from "../../domain/memory/memoryRecord.js"
import { type Command, type CommandRisk, type CommandServices, NO_RISK, type Validation, invalid, ok } from "./command.js"
import { sequentialIds } from "../../shared/clock.js"

abstract class BaseCommand implements Command {
    abstract readonly type: CommandType
    readonly silent: boolean = false
    constructor(
        readonly id: string,
        readonly origin: string
    ) {}
    abstract describe(): CommandSummary
    abstract validate(services: CommandServices): Promise<Validation>
    abstract execute(services: CommandServices): Promise<CommandSummary>
    async assess(_services: CommandServices): Promise<CommandRisk> {
        return { ...NO_RISK, fromLlm: this.origin.startsWith("llm") }
    }
}

const sameValue = (a: string, b: string) => normalize(a) === normalize(b)

export interface RememberInput {
    category: MemoryCategory
    key: string
    value: string
    confidence: number
    silent: boolean
    source: MemorySource
    minConfidence: number
}

export class RememberCommand extends BaseCommand {
    readonly type = "remember" as const
    override readonly silent: boolean
    constructor(id: string, origin: string, private readonly input: RememberInput) {
        super(id, origin)
        this.silent = input.silent
    }
    describe(): CommandSummary {
        return { type: this.type, key: this.input.key, value: this.input.value }
    }
    async validate(): Promise<Validation> {
        const draft = createMemoryRecord({ ...this.input }, new Date(), sequentialIds())
        const problems = validateMemory(draft)
        return problems.length ? invalid(problems.join("; ")) : ok
    }
    override async assess(services: CommandServices): Promise<CommandRisk> {
        const existing = await services.memory.get(this.input.category, this.input.key)
        return {
            ...(await super.assess(services)),
            overwrites: !!existing && !sameValue(existing.value, this.input.value),
            lowConfidence: this.input.confidence < this.input.minConfidence,
        }
    }
    async execute(services: CommandServices): Promise<CommandSummary> {
        const { record, previousValue } = await services.memory.remember(this.input)
        return { ...this.describe(), key: record.key, previousValue }
    }
}

export class UpdateMemoryCommand extends BaseCommand {
    readonly type = "update_memory" as const
    constructor(id: string, origin: string, private readonly input: { category: MemoryCategory; key: string; value: string; source: MemorySource }) {
        super(id, origin)
    }
    describe(): CommandSummary {
        return { type: this.type, key: this.input.key, value: this.input.value }
    }
    async validate(): Promise<Validation> {
        return this.input.key && this.input.value ? ok : invalid("empty key or value")
    }
    override async assess(services: CommandServices): Promise<CommandRisk> {
        const existing = await services.memory.get(this.input.category, this.input.key)
        return { ...(await super.assess(services)), overwrites: !!existing && !sameValue(existing.value, this.input.value) }
    }
    async execute(services: CommandServices): Promise<CommandSummary> {
        const { previousValue } = await services.memory.remember({ ...this.input, confidence: 0.95 })
        return { ...this.describe(), previousValue }
    }
}

export class DeleteMemoryCommand extends BaseCommand {
    readonly type = "delete_memory" as const
    constructor(id: string, origin: string, private readonly targets: Array<{ id: string; key: string; value: string }>) {
        super(id, origin)
    }
    describe(): CommandSummary {
        return { type: this.type, items: this.targets.map(({ key, value }) => ({ key, value })) }
    }
    async validate(services: CommandServices): Promise<Validation> {
        if (!this.targets.length) return invalid("nothing to delete")
        for (const target of this.targets) {
            if (!(await services.memory.list()).some((r) => r.id === target.id)) return invalid("memory no longer exists")
        }
        return ok
    }
    override async assess(services: CommandServices): Promise<CommandRisk> {
        return { ...(await super.assess(services)), destructive: true }
    }
    async execute(services: CommandServices): Promise<CommandSummary> {
        for (const target of this.targets) await services.memory.forget(target.id)
        return this.describe()
    }
}

export interface ReminderInput {
    what: string
    whenText: string
    dueAt: Date
}

export class CreateReminderCommand extends BaseCommand {
    readonly type = "create_reminder" as const
    constructor(id: string, origin: string, private readonly input: ReminderInput, private readonly source: MemorySource) {
        super(id, origin)
    }
    describe(): CommandSummary {
        return { type: this.type, what: this.input.what, when: this.input.whenText }
    }
    async validate(services: CommandServices): Promise<Validation> {
        if (!this.input.what.trim()) return invalid("empty reminder")
        if (this.input.dueAt.getTime() < services.clock.now().getTime() - 60_000) return invalid("past")
        return ok
    }
    async execute(services: CommandServices): Promise<CommandSummary> {
        await services.memory.remember({
            category: "episodic",
            key: `reminder.${slug(this.input.what, 6)}`,
            value: this.input.what,
            confidence: 1,
            source: this.source,
            expiresAt: new Date(this.input.dueAt.getTime() + 30 * 86_400_000),
            metadata: { dueAt: this.input.dueAt.toISOString(), when: this.input.whenText },
        })
        return this.describe()
    }
}

export class SetPreferenceCommand extends BaseCommand {
    readonly type = "set_preference" as const
    constructor(id: string, origin: string, private readonly input: { preference: "nickname" | "emoji"; value: string }, private readonly source: MemorySource) {
        super(id, origin)
    }
    describe(): CommandSummary {
        return { type: this.type, preference: this.input.preference, value: this.input.value }
    }
    async validate(): Promise<Validation> {
        if (this.input.preference === "nickname") return /^[\p{L}][\p{L}\- ]{1,19}$/u.test(this.input.value) ? ok : invalid("bad nickname")
        return this.input.value === "on" || this.input.value === "off" ? ok : invalid("bad emoji preference")
    }
    override async assess(services: CommandServices): Promise<CommandRisk> {
        return { ...(await super.assess(services)), changesPersonality: true }
    }
    async execute(services: CommandServices): Promise<CommandSummary> {
        const key = this.input.preference === "nickname" ? RELATIONSHIP_KEYS.nickname : RELATIONSHIP_KEYS.emojis
        await services.memory.remember({ category: "relationship", key, value: this.input.value, confidence: 1, source: this.source })
        return this.describe()
    }
}
