import type { Message } from "../../domain/conversation/message.js"

export class WorkingMemory {
    turn = 0
    lastUser = ""
    repeats = 0
    idle = 0
    plan?: { turn: number }
    readonly asked = new Map<string, number>()
    private readonly messages: Message[] = []

    constructor(private readonly capacity = 20) {}

    remember(message: Message) {
        this.messages.push(message)
        while (this.messages.length > this.capacity) this.messages.shift()
    }

    get recent(): readonly Message[] {
        return this.messages
    }
}
