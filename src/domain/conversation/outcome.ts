import type { CommandSummary } from "./commandSummary.js"
import type { PendingAction } from "./dialogueState.js"

export type ActionOutcome =
    | { kind: "executed"; summary: CommandSummary; silent: boolean }
    | { kind: "needs_confirmation"; summary: CommandSummary }
    | { kind: "needs_information"; missing: "what" | "when"; unclear: boolean; what?: string }
    | { kind: "cancelled"; target: "command" | "draft" | "question"; summary?: CommandSummary }
    | { kind: "rejected"; reason: string }
    | { kind: "failed"; reason: string }
    | { kind: "reask"; because: "maybe" | "clarify" | "unclear"; pending: PendingAction }
    | { kind: "companion"; people: string[] }
    | { kind: "acknowledged"; sentiment: "positive" | "neutral" | "negative" }
    | { kind: "learned"; key: string; value: string }
    | { kind: "skipped" }
