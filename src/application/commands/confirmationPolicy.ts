import { type Specification, anyOf, spec } from "../../shared/specification.js"
import type { CommandRisk } from "./command.js"

export const destructive = spec<CommandRisk>("destructive", (r) => r.destructive)
export const overwritesMemory = spec<CommandRisk>("overwrites existing memory", (r) => r.overwrites)
export const lowConfidence = spec<CommandRisk>("low confidence", (r) => r.lowConfidence)
export const changesPersonality = spec<CommandRisk>("changes personality", (r) => r.changesPersonality)
export const fromLlm = spec<CommandRisk>("requested by an LLM", (r) => r.fromLlm)

export const requiresConfirmation: Specification<CommandRisk> = anyOf("requires confirmation", destructive, overwritesMemory, lowConfidence, changesPersonality, fromLlm)
