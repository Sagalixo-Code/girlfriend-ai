import type { CommandSummary, CommandType } from "../../domain/conversation/commandSummary.js"
import type { Clock } from "../../shared/clock.js"
import type { MemoryService } from "../memory/memoryService.js"

export interface CommandServices {
    memory: MemoryService
    clock: Clock
}

export type Validation = { valid: true } | { valid: false; reason: string }

export interface CommandRisk {
    destructive: boolean
    overwrites: boolean
    lowConfidence: boolean
    changesPersonality: boolean
    fromLlm: boolean
}

export const NO_RISK: CommandRisk = { destructive: false, overwrites: false, lowConfidence: false, changesPersonality: false, fromLlm: false }

export interface Command {
    readonly id: string
    readonly type: CommandType
    readonly origin: string
    readonly silent: boolean
    describe(): CommandSummary
    validate(services: CommandServices): Promise<Validation>
    assess(services: CommandServices): Promise<CommandRisk>
    execute(services: CommandServices): Promise<CommandSummary>
}

export const ok: Validation = { valid: true }
export const invalid = (reason: string): Validation => ({ valid: false, reason })
