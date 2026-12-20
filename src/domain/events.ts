import type { CharacterStats, Mood } from "./character/mood.js"
import type { DialogueStatus } from "./conversation/dialogueState.js"
import type { MemoryRecord } from "./memory/memoryRecord.js"

export type DomainEvent =
    | { type: "stats.changed"; at: string; before: CharacterStats; after: CharacterStats; cause: string }
    | { type: "mood.changed"; at: string; from: Mood; to: Mood }
    | { type: "dialogue.changed"; at: string; from: DialogueStatus; to: DialogueStatus }
    | { type: "memory.created"; at: string; record: MemoryRecord }
    | { type: "memory.updated"; at: string; record: MemoryRecord; previousValue: string }
    | { type: "memory.deleted"; at: string; record: MemoryRecord }
    | { type: "command.executed" | "command.cancelled" | "command.rejected" | "command.failed"; at: string; commandId: string; commandType: string; detail?: string }

export type EventType = DomainEvent["type"]

export function replayStats(events: readonly DomainEvent[], initial: CharacterStats): CharacterStats {
    return events.reduce<CharacterStats>((stats, event) => (event.type === "stats.changed" ? event.after : stats), initial)
}
