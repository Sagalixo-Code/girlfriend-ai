import { appendFile, mkdir, readFile } from "node:fs/promises"
import { dirname } from "node:path"
import type { DomainEvent } from "../../domain/events.js"
import { type Logger, nullLogger } from "../../shared/logger.js"

export interface EventStore {
    append(event: DomainEvent): Promise<void>
    readAll(): Promise<DomainEvent[]>
}

export class InMemoryEventStore implements EventStore {
    readonly events: DomainEvent[] = []
    async append(event: DomainEvent) {
        this.events.push(event)
    }
    async readAll() {
        return [...this.events]
    }
}

export class JsonlEventStore implements EventStore {
    private chain: Promise<void> = Promise.resolve()

    constructor(
        private readonly filePath: string,
        private readonly logger: Logger = nullLogger
    ) {}

    append(event: DomainEvent): Promise<void> {
        this.chain = this.chain
            .then(async () => {
                await mkdir(dirname(this.filePath), { recursive: true })
                await appendFile(this.filePath, JSON.stringify(event) + "\n", "utf8")
            })
            .catch((error) => this.logger.error("failed to append event", error))
        return this.chain
    }

    async readAll(): Promise<DomainEvent[]> {
        let raw: string
        try {
            raw = await readFile(this.filePath, "utf8")
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
            throw error
        }
        const events: DomainEvent[] = []
        for (const line of raw.split("\n")) {
            if (!line.trim()) continue
            try {
                events.push(JSON.parse(line) as DomainEvent)
            } catch {
                this.logger.warn("skipping unreadable event line")
            }
        }
        return events
    }
}
