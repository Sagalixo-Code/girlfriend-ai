import type { CommandSummary } from "./commandSummary.js"
import type { AnswerTopic, CommandRequest } from "./intent.js"

export type DialogueStatus = "idle" | "awaiting_confirmation" | "awaiting_answer" | "collecting_information"

export interface CommandDraft {
    request: Extract<CommandRequest, { kind: "reminder" }>
}

export type PendingAction =
    | { kind: "confirm_command"; commandId: string; summary: CommandSummary; createdAtTurn: number; expiresAtTurn: number }
    | { kind: "answer_question"; topic: AnswerTopic; profileKey?: string; createdAtTurn: number; expiresAtTurn: number }
    | { kind: "collect_information"; draft: CommandDraft; missing: "what" | "when"; createdAtTurn: number; expiresAtTurn: number }

export interface DialogueState {
    status: DialogueStatus
    pending?: PendingAction
}

export const IDLE: DialogueState = { status: "idle" }

export type DialogueTrigger = "request_confirmation" | "ask_question" | "request_information" | "resolve" | "cancel" | "expire"

const STATUS_FOR_PENDING: Record<PendingAction["kind"], DialogueStatus> = {
    confirm_command: "awaiting_confirmation",
    answer_question: "awaiting_answer",
    collect_information: "collecting_information",
}

export const TRANSITIONS: Record<DialogueStatus, Partial<Record<DialogueTrigger, DialogueStatus>>> = {
    idle: { request_confirmation: "awaiting_confirmation", ask_question: "awaiting_answer", request_information: "collecting_information" },
    awaiting_confirmation: { resolve: "idle", cancel: "idle", expire: "idle" },
    awaiting_answer: { resolve: "idle", cancel: "idle", expire: "idle" },
    collecting_information: { resolve: "idle", cancel: "idle", expire: "idle", request_information: "collecting_information" },
}

export class InvalidTransitionError extends Error {
    constructor(from: DialogueStatus, trigger: DialogueTrigger) {
        super(`Invalid dialogue transition: ${from} --${trigger}-->`)
    }
}

export const triggerForPending = (pending: PendingAction): DialogueTrigger =>
    pending.kind === "confirm_command" ? "request_confirmation" : pending.kind === "answer_question" ? "ask_question" : "request_information"

export function transition(state: DialogueState, trigger: DialogueTrigger, pending?: PendingAction): DialogueState {
    const next = TRANSITIONS[state.status][trigger]
    if (!next) throw new InvalidTransitionError(state.status, trigger)
    if (next === "idle") return IDLE
    if (!pending || STATUS_FOR_PENDING[pending.kind] !== next) {
        throw new Error(`Trigger ${trigger} needs a pending action matching status ${next}`)
    }
    return { status: next, pending }
}

export const isPendingExpired = (pending: PendingAction, turn: number) => turn > pending.expiresAtTurn
