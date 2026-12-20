import type { IdGenerator } from "../../shared/clock.js"

export interface Message {
    id: string
    author: "user" | "emily"
    text: string
    timestamp: Date
}

export function createMessage(author: Message["author"], text: string, now: Date, ids: IdGenerator): Message {
    return { id: ids.next(), author, text, timestamp: now }
}
