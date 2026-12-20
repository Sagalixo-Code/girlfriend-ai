import type { PendingAction } from "../../domain/conversation/dialogueState.js"
import type { CommandRequest } from "../../domain/conversation/intent.js"
import type { ActionOutcome } from "../../domain/conversation/outcome.js"
import type { DialogueManager } from "../conversation/dialogueManager.js"
import type { CommandFactory } from "./commandFactory.js"
import type { CommandHandler } from "./commandHandler.js"

export interface Routed {
    outcome: ActionOutcome
    pending?: PendingAction
}

export class ActionRouter {
    constructor(
        private readonly factory: CommandFactory,
        private readonly handler: CommandHandler,
        private readonly dialogue: DialogueManager
    ) {}

    async route(request: CommandRequest, context: { turn: number; origin: string; messageId?: string }): Promise<Routed> {
        const made = await this.factory.fromRequest(request, context)
        switch (made.kind) {
            case "rejected":
                return { outcome: { kind: "rejected", reason: made.reason } }
            case "needs_information":
                return {
                    outcome: { kind: "needs_information", missing: made.missing, unclear: made.unclear, what: made.draft.request.what },
                    pending: this.dialogue.collection(made.draft, made.missing, context.turn),
                }
            case "command": {
                const result = await this.handler.submit(made.command)
                switch (result.status) {
                    case "executed":
                        return { outcome: { kind: "executed", summary: result.summary, silent: result.silent } }
                    case "needs_confirmation":
                        return {
                            outcome: { kind: "needs_confirmation", summary: result.summary },
                            pending: this.dialogue.confirmation(result.commandId, result.summary, context.turn),
                        }
                    case "rejected":
                        return { outcome: { kind: "rejected", reason: result.reason } }
                    case "failed":
                        return { outcome: { kind: "failed", reason: result.reason } }
                    case "cancelled":
                        return { outcome: { kind: "cancelled", target: "command", summary: result.summary } }
                }
            }
        }
    }
}
