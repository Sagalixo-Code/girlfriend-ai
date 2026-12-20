export interface EventBus<E extends { type: string }> {
    publish(event: E): void
    subscribe<T extends E["type"]>(type: T | "*", handler: (event: Extract<E, { type: T }>) => void): () => void
}

export function createEventBus<E extends { type: string }>(onError: (error: unknown) => void = () => {}): EventBus<E> {
    const handlers = new Map<string, Set<(event: any) => void>>()
    return {
        publish(event) {
            for (const key of [event.type, "*"]) {
                for (const handler of [...(handlers.get(key) ?? [])]) {
                    try {
                        handler(event)
                    } catch (error) {
                        onError(error)
                    }
                }
            }
        },
        subscribe(type, handler) {
            const set = handlers.get(type) ?? new Set()
            set.add(handler)
            handlers.set(type, set)
            return () => set.delete(handler)
        },
    }
}
