import type { CommandDraft } from "../../domain/conversation/dialogueState.js"
import type { CommandRequest } from "../../domain/conversation/intent.js"
import type { MemorySource } from "../../domain/memory/memoryRecord.js"
import { findWhenExpressions, resolveWhen, stripWhenExpressions } from "../../infrastructure/nlp/dateParser.js"
import { normalize } from "../../infrastructure/nlp/normalizer.js"
import type { Clock, IdGenerator } from "../../shared/clock.js"
import type { MemoryService } from "../memory/memoryService.js"
import type { Command } from "./command.js"
import { CreateReminderCommand, DeleteMemoryCommand, RememberCommand, SetPreferenceCommand, UpdateMemoryCommand } from "./commands.js"

export type RejectionReason = "empty_target" | "nothing_found"

export type FactoryResult =
    | { kind: "command"; command: Command }
    | { kind: "needs_information"; draft: CommandDraft; missing: "what" | "when"; unclear: boolean }
    | { kind: "rejected"; reason: RejectionReason }

export interface RequestContext {
    origin: string
    messageId?: string
}

export class CommandFactory {
    constructor(
        private readonly memory: MemoryService,
        private readonly clock: Clock,
        private readonly ids: IdGenerator,
        private readonly autoRememberMinConfidence: number
    ) {}

    async fromRequest(request: CommandRequest, context: RequestContext): Promise<FactoryResult> {
        const id = this.ids.next()
        const llm = context.origin.startsWith("llm")
        const userSource: MemorySource = { kind: llm ? "llm" : "user_message", messageId: context.messageId }

        switch (request.kind) {
            case "remember": {
                const confidence = request.explicit ? 0.95 : 0.7
                return {
                    kind: "command",
                    command: new RememberCommand(id, context.origin, {
                        category: request.category,
                        key: request.key,
                        value: request.value,
                        confidence,
                        silent: !request.explicit,
                        source: request.explicit ? userSource : { kind: "inferred", messageId: context.messageId },
                        minConfidence: this.autoRememberMinConfidence,
                    }),
                }
            }
            case "update":
                return { kind: "command", command: new UpdateMemoryCommand(id, context.origin, { category: request.category, key: request.key, value: request.value, source: userSource }) }
            case "forget": {
                if (!request.target) return { kind: "rejected", reason: "empty_target" }
                const found = await this.memory.search(request.target)
                if (!found.length) return { kind: "rejected", reason: "nothing_found" }
                return { kind: "command", command: new DeleteMemoryCommand(id, context.origin, found.map(({ id: recordId, key, value }) => ({ id: recordId, key, value }))) }
            }
            case "preference":
                return { kind: "command", command: new SetPreferenceCommand(id, context.origin, { preference: request.preference, value: request.value }, userSource) }
            case "reminder":
                return this.reminder(id, request, context, userSource)
        }
    }

    completeDraft(draft: CommandDraft, answer: string, missing: "what" | "when"): CommandRequest & { kind: "reminder" } {
        const normalized = normalize(answer)
        if (missing === "when") return { ...draft.request, when: findWhenExpressions(normalized).join(" ") || normalized }
        const when = draft.request.when ?? (findWhenExpressions(normalized).join(" ") || undefined)
        return { ...draft.request, what: stripWhenExpressions(normalized) || normalized, when }
    }

    private reminder(id: string, request: Extract<CommandRequest, { kind: "reminder" }>, context: RequestContext, source: MemorySource): FactoryResult {
        const draft: CommandDraft = { request }
        if (!request.what) return { kind: "needs_information", draft, missing: "what", unclear: false }
        if (!request.when) return { kind: "needs_information", draft, missing: "when", unclear: false }
        const dueAt = resolveWhen(request.when, this.clock.now())
        if (!dueAt) return { kind: "needs_information", draft, missing: "when", unclear: true }
        return { kind: "command", command: new CreateReminderCommand(id, context.origin, { what: request.what, whenText: request.when, dueAt }, source) }
    }
}
