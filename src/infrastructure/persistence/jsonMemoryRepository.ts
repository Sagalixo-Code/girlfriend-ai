import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { type MemoryRecord, isMemoryRecordShape } from "../../domain/memory/memoryRecord.js"
import { type Logger, nullLogger } from "../../shared/logger.js"
import { InMemoryMemoryRepository } from "./inMemoryMemoryRepository.js"
import type { MemoryFilter } from "./memoryRepository.js"
import type { MemoryCategory } from "../../domain/memory/memoryCategory.js"

interface FileFormat {
    version: 1
    records: MemoryRecord[]
}

export class JsonMemoryRepository extends InMemoryMemoryRepository {
    private loaded: Promise<void> | undefined
    private writeChain: Promise<void> = Promise.resolve()

    constructor(
        private readonly filePath: string,
        private readonly logger: Logger = nullLogger
    ) {
        super()
    }

    private ensureLoaded(): Promise<void> {
        this.loaded ??= this.load()
        return this.loaded
    }

    private async load(): Promise<void> {
        let raw: string
        try {
            raw = await readFile(this.filePath, "utf8")
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return
            throw error
        }
        try {
            const parsed = JSON.parse(raw) as Partial<FileFormat>
            if (!Array.isArray(parsed.records)) throw new Error("missing records array")
            for (const candidate of parsed.records) {
                if (isMemoryRecordShape(candidate)) this.records.set(candidate.id, candidate)
                else this.logger.warn("skipping invalid memory record", candidate)
            }
        } catch (error) {
            const aside = `${this.filePath}.corrupt-${Date.now()}`
            await rename(this.filePath, aside)
            this.logger.error(`memory file was unreadable; moved to ${aside}`, error)
        }
    }

    private persist(): Promise<void> {
        const snapshot: FileFormat = { version: 1, records: [...this.records.values()] }
        this.writeChain = this.writeChain.then(async () => {
            await mkdir(dirname(this.filePath), { recursive: true })
            const tmp = `${this.filePath}.tmp`
            await writeFile(tmp, JSON.stringify(snapshot, null, 2), "utf8")
            await rename(tmp, this.filePath)
        })
        return this.writeChain
    }

    override async findById(id: string) {
        await this.ensureLoaded()
        return super.findById(id)
    }
    override async findByKey(category: MemoryCategory, key: string) {
        await this.ensureLoaded()
        return super.findByKey(category, key)
    }
    override async findAll(filter?: MemoryFilter) {
        await this.ensureLoaded()
        return super.findAll(filter)
    }
    override async save(record: MemoryRecord) {
        await this.ensureLoaded()
        await super.save(record)
        await this.persist()
    }
    override async delete(id: string) {
        await this.ensureLoaded()
        const existed = await super.delete(id)
        if (existed) await this.persist()
        return existed
    }
}
