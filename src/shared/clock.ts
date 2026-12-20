import { randomUUID } from "node:crypto"

export interface Clock {
    now(): Date
}

export const systemClock: Clock = { now: () => new Date() }

export function fixedClock(start: Date): Clock & { advance(ms: number): void } {
    let current = start.getTime()
    return {
        now: () => new Date(current),
        advance(ms: number) {
            current += ms
        },
    }
}

export interface IdGenerator {
    next(): string
}

export const uuidGenerator: IdGenerator = { next: () => randomUUID() }

export function sequentialIds(prefix = "id"): IdGenerator {
    let n = 0
    return { next: () => `${prefix}-${++n}` }
}
