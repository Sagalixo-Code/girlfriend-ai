import type { CommandSummary } from "../../domain/conversation/commandSummary.js"
import type { DomainEvent } from "../../domain/events.js"
import type { Clock } from "../../shared/clock.js"
import type { EventBus } from "../../shared/eventBus.js"
import { type Logger, nullLogger } from "../../shared/logger.js"
import type { Specification } from "../../shared/specification.js"
import type { Command, CommandRisk, CommandServices } from "./command.js"

export type CommandStatus = "pending" | "executed" | "cancelled" | "rejected" | "failed"

export interface CommandRecord {
    id: string
    type: string
    origin: string
    status: CommandStatus
    createdAt: string
    updatedAt: string
    detail?: string
}

export type CommandResult =
    | { status: "executed"; commandId: string; summary: CommandSummary; silent: boolean }
    | { status: "needs_confirmation"; commandId: string; summary: CommandSummary }
    | { status: "cancelled"; commandId: string; summary: CommandSummary }
    | { status: "rejected"; commandId: string; reason: string }
    | { status: "failed"; commandId: string; reason: string }

export class CommandHandler {
    private readonly waiting = new Map<string, Command>()
    private readonly log = new Map<string, CommandRecord>()

    constructor(
        private readonly services: CommandServices,
        private readonly needsConfirmation: Specification<CommandRisk>,
        private readonly bus: EventBus<DomainEvent>,
        private readonly clock: Clock,
        private readonly logger: Logger = nullLogger
    ) {}

    get records(): readonly CommandRecord[] {
        return [...this.log.values()]
    }

    async submit(command: Command): Promise<CommandResult> {
        this.track(command, "pending")
        const validation = await command.validate(this.services)
        if (!validation.valid) return this.reject(command, validation.reason)

        const risk = await command.assess(this.services)
        if (this.needsConfirmation.isSatisfiedBy(risk)) {
            this.waiting.set(command.id, command)
            return { status: "needs_confirmation", commandId: command.id, summary: await this.summaryWithContext(command) }
        }
        return this.run(command)
    }

    async confirm(commandId: string): Promise<CommandResult> {
        const command = this.waiting.get(commandId)
        if (!command) return { status: "rejected", commandId, reason: "unknown_command" }
        this.waiting.delete(commandId)
        const validation = await command.validate(this.services)
        if (!validation.valid) return this.reject(command, validation.reason)
        return this.run(command)
    }

    cancel(commandId: string): CommandResult {
        const command = this.waiting.get(commandId)
        if (!command) return { status: "rejected", commandId, reason: "unknown_command" }
        this.waiting.delete(commandId)
        this.update(command.id, "cancelled")
        this.bus.publish({ type: "command.cancelled", at: this.now(), commandId, commandType: command.type })
        return { status: "cancelled", commandId, summary: command.describe() }
    }

    private async run(command: Command): Promise<CommandResult> {
        try {
            const summary = await command.execute(this.services)
            this.update(command.id, "executed")
            this.bus.publish({ type: "command.executed", at: this.now(), commandId: command.id, commandType: command.type })
            return { status: "executed", commandId: command.id, summary, silent: command.silent }
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error)
            this.logger.error(`command ${command.type} failed`, error)
            this.update(command.id, "failed", reason)
            this.bus.publish({ type: "command.failed", at: this.now(), commandId: command.id, commandType: command.type, detail: reason })
            return { status: "failed", commandId: command.id, reason }
        }
    }

    private reject(command: Command, reason: string): CommandResult {
        this.update(command.id, "rejected", reason)
        this.bus.publish({ type: "command.rejected", at: this.now(), commandId: command.id, commandType: command.type, detail: reason })
        return { status: "rejected", commandId: command.id, reason }
    }

    private async summaryWithContext(command: Command): Promise<CommandSummary> {
        const summary = command.describe()
        if ((summary.type === "remember" || summary.type === "update_memory") && summary.key) {
            const existing = (await this.services.memory.list()).find((r) => r.key === summary.key && r.category !== "working")
            if (existing) return { ...summary, previousValue: existing.value }
        }
        return summary
    }

    private now = () => this.clock.now().toISOString()

    private track(command: Command, status: CommandStatus) {
        const at = this.now()
        this.log.set(command.id, { id: command.id, type: command.type, origin: command.origin, status, createdAt: at, updatedAt: at })
    }

    private update(id: string, status: CommandStatus, detail?: string) {
        const record = this.log.get(id)
        if (record) this.log.set(id, { ...record, status, detail, updatedAt: this.now() })
    }
}
