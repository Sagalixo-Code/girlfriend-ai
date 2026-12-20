import type { CommandSummary } from "../../domain/conversation/commandSummary.js"
import { type CommandDraft, type DialogueTrigger, type PendingAction, isPendingExpired, transition, triggerForPending } from "../../domain/conversation/dialogueState.js"
import type { DomainEvent } from "../../domain/events.js"
import type { AnswerTopic } from "../../domain/conversation/intent.js"
import type { Clock } from "../../shared/clock.js"
import type { EventBus } from "../../shared/eventBus.js"
import type { Session } from "./session.js"

export class DialogueManager {
    constructor(
        private readonly bus: EventBus<DomainEvent>,
        private readonly clock: Clock,
        private readonly ttlTurns: number
    ) {}

    confirmation(commandId: string, summary: CommandSummary, turn: number): PendingAction {
        return { kind: "confirm_command", commandId, summary, createdAtTurn: turn, expiresAtTurn: turn + this.ttlTurns }
    }
    question(topic: AnswerTopic, turn: number, profileKey?: string): PendingAction {
        return { kind: "answer_question", topic, profileKey, createdAtTurn: turn, expiresAtTurn: turn + this.ttlTurns }
    }
    collection(draft: CommandDraft, missing: "what" | "when", turn: number): PendingAction {
        return { kind: "collect_information", draft, missing, createdAtTurn: turn, expiresAtTurn: turn + this.ttlTurns }
    }

    stale(session: Session, turn: number): PendingAction | undefined {
        const pending = session.dialogue.pending
        return pending && isPendingExpired(pending, turn) ? pending : undefined
    }

    open(session: Session, pending: PendingAction): PendingAction | undefined {
        const current = session.dialogue
        const refresh = current.status === "collecting_information" && pending.kind === "collect_information"
        const replaced = refresh ? undefined : current.status === "idle" ? undefined : this.close(session, "cancel")
        this.apply(session, transition(session.dialogue, triggerForPending(pending), pending))
        return replaced
    }

    close(session: Session, trigger: Extract<DialogueTrigger, "resolve" | "cancel" | "expire">): PendingAction | undefined {
        const pending = session.dialogue.pending
        if (session.dialogue.status === "idle") return undefined
        this.apply(session, transition(session.dialogue, trigger))
        return pending
    }

    private apply(session: Session, next: Session["dialogue"]) {
        const from = session.dialogue.status
        session.dialogue = next
        if (from !== next.status) this.bus.publish({ type: "dialogue.changed", at: this.clock.now().toISOString(), from, to: next.status })
    }
}
