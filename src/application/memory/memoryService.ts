import type { Relationship } from "../../domain/character/relationship.js"
import { relationshipFrom } from "../../domain/character/relationship.js"
import type { DomainEvent } from "../../domain/events.js"
import type { Entity } from "../../domain/conversation/intent.js"
import type { MemoryCategory } from "../../domain/memory/memoryCategory.js"
import { type MemoryRecord, type NewMemory, createMemoryRecord, isExpired, validateMemory } from "../../domain/memory/memoryRecord.js"
import type { MemoryFilter, MemoryRepository } from "../../infrastructure/persistence/memoryRepository.js"
import { normalize } from "../../infrastructure/nlp/normalizer.js"
import type { Clock, IdGenerator } from "../../shared/clock.js"
import type { EventBus } from "../../shared/eventBus.js"

export class InvalidMemoryError extends Error {
    constructor(readonly reasons: string[]) {
        super(`Invalid memory: ${reasons.join("; ")}`)
    }
}

export interface RememberResult {
    record: MemoryRecord
    created: boolean
    previousValue?: string
}

const TOPIC_WORDS: Record<string, string[]> = {
    home: ["moro", "mora", "morar", "vivo", "vive", "cidade", "casa", "endereco"],
    job: ["trabalho", "trabalha", "trabalhar", "emprego", "profissao", "serviço", "servico"],
    birthday: ["aniversario", "niver", "nasci", "nascimento", "nasceu"],
    name: ["nome", "chamo", "chama", "apelido"],
    likes: ["gosto", "gosta", "curto", "adoro", "amo", "favorito", "favorita"],
    dislikes: ["odeio", "odeia", "detesto", "desgosto"],
    outing: ["sai", "sair", "saiu", "saindo", "role", "festa", "balada", "bar", "passeio"],
    person: ["quem", "pessoa", "amigo", "amiga", "conheco"],
}

const STOPWORDS = new Set([
    "de", "do", "da", "dos", "das", "que", "qual", "quais", "eu", "meu", "minha", "meus", "minhas", "voce", "vc", "sabe", "lembra", "lembro", "e", "eh", "o", "a", "os", "as",
    "em", "na", "no", "quem", "onde", "quando", "como", "por", "q", "me", "diz", "fala", "um", "uma", "ta", "to", "tem", "pra", "para", "com", "se", "ja", "nao", "mais", "sobre", "disse",
])

export class MemoryService {
    constructor(
        private readonly repository: MemoryRepository,
        private readonly bus: EventBus<DomainEvent>,
        private readonly clock: Clock,
        private readonly ids: IdGenerator
    ) {}

    async remember(input: NewMemory): Promise<RememberResult> {
        const now = this.clock.now()
        const draft = createMemoryRecord(input, now, this.ids)
        const problems = validateMemory(draft)
        if (problems.length) throw new InvalidMemoryError(problems)

        const existing = await this.repository.findByKey(draft.category, draft.key)
        if (!existing || isExpired(existing, now)) {
            if (existing) await this.repository.delete(existing.id)
            await this.repository.save(draft)
            this.bus.publish({ type: "memory.created", at: draft.createdAt, record: draft })
            return { record: draft, created: true }
        }
        const updated: MemoryRecord = {
            ...existing,
            value: draft.value,
            confidence: Math.max(draft.confidence, existing.value === draft.value ? existing.confidence : 0),
            updatedAt: draft.updatedAt,
            expiresAt: draft.expiresAt,
            source: draft.source,
            metadata: draft.metadata ?? existing.metadata,
        }
        await this.repository.save(updated)
        this.bus.publish({ type: "memory.updated", at: updated.updatedAt, record: updated, previousValue: existing.value })
        return { record: updated, created: false, previousValue: existing.value }
    }

    async get(category: MemoryCategory, key: string): Promise<MemoryRecord | undefined> {
        const record = await this.repository.findByKey(category, key)
        return record && !isExpired(record, this.clock.now()) ? record : undefined
    }

    async list(filter?: MemoryFilter): Promise<MemoryRecord[]> {
        const now = this.clock.now()
        return (await this.repository.findAll(filter)).filter((r) => !isExpired(r, now))
    }

    async forget(id: string): Promise<boolean> {
        const record = await this.repository.findById(id)
        if (!record) return false
        await this.repository.delete(id)
        this.bus.publish({ type: "memory.deleted", at: this.clock.now().toISOString(), record })
        return true
    }

    async purgeExpired(): Promise<number> {
        const now = this.clock.now()
        const expired = (await this.repository.findAll()).filter((r) => isExpired(r, now))
        for (const record of expired) await this.repository.delete(record.id)
        return expired.length
    }

    async search(query: string, limit = 3): Promise<MemoryRecord[]> {
        const tokens = normalize(query)
            .split(" ")
            .filter((t) => t.length > 1 && !STOPWORDS.has(t))
        if (!tokens.length) return []

        const scored = (await this.list())
            .filter((r) => r.category !== "working")
            .map((record) => {
                const head = record.key.split(".")[0]
                const keyWords = new Set(normalize(record.key.replace(/[._]/g, " ")).split(" "))
                const valueWords = new Set(normalize(record.value).split(" "))
                const topics = new Set((TOPIC_WORDS[head] ?? []).map(normalize))
                let score = 0
                for (const token of tokens) {
                    if (topics.has(token)) score += 2
                    else if (keyWords.has(token)) score += 2
                    else if (valueWords.has(token)) score += 1
                }
                return { record, score }
            })
            .filter((entry) => entry.score > 0)
            .sort((a, b) => b.score - a.score || b.record.updatedAt.localeCompare(a.record.updatedAt))

        if (!scored.length) return []
        const best = scored[0].score
        return scored.filter((entry) => entry.score === best).slice(0, limit).map((entry) => entry.record)
    }

    async findRelated(entities: Entity[]): Promise<MemoryRecord[]> {
        if (!entities.length) return []
        const all = (await this.list()).filter((r) => r.category !== "working")
        const related = new Map<string, MemoryRecord>()
        for (const entity of entities) {
            const needle = normalize(entity.value)
            if (!needle) continue
            for (const record of all) {
                const haystack = ` ${normalize(record.key.replace(/[._]/g, " "))} ${normalize(record.value)} `
                if (haystack.includes(` ${needle} `)) {
                    related.set(record.id, record)
                    entity.memoryIds = [...(entity.memoryIds ?? []), record.id]
                }
            }
        }
        return [...related.values()]
    }

    async relationship(defaultName: string): Promise<Relationship> {
        const records = [...(await this.list({ category: "relationship" })), ...(await this.list({ category: "semantic" }))]
        return relationshipFrom(records, defaultName)
    }

    async dueReminders(): Promise<MemoryRecord[]> {
        const now = this.clock.now().getTime()
        return (await this.list({ category: "episodic", keyPrefix: "reminder." })).filter((r) => r.metadata?.dueAt && Date.parse(r.metadata.dueAt) <= now)
    }
}
