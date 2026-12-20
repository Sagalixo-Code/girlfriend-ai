import type { Interpretation } from "../../domain/conversation/intent.js"
import type { ClassificationInput, IntentClassifier } from "../ai/classifiers/intentClassifier.js"
import type { Logger } from "../../shared/logger.js"

export class LoggingClassifier implements IntentClassifier {
    readonly name: string
    constructor(
        private readonly inner: IntentClassifier,
        private readonly logger: Logger
    ) {
        this.name = inner.name
    }
    async classify(input: ClassificationInput): Promise<Interpretation> {
        const started = performance.now()
        const result = await this.inner.classify(input)
        this.logger.debug(`classified in ${(performance.now() - started).toFixed(1)}ms`, {
            origin: result.origin,
            intents: result.intents.map((i) => i.name),
            confidence: Number(result.confidence.toFixed(2)),
            act: result.dialogueAct,
            commands: result.commandRequests.map((c) => c.kind),
        })
        return result
    }
}

export class CachingClassifier implements IntentClassifier {
    readonly name: string
    private readonly cache = new Map<string, Interpretation>()
    constructor(
        private readonly inner: IntentClassifier,
        private readonly capacity = 200
    ) {
        this.name = inner.name
    }
    async classify(input: ClassificationInput): Promise<Interpretation> {
        const key = input.text.original.trim().toLowerCase()
        const hit = this.cache.get(key)
        if (hit) return structuredClone(hit)
        const result = await this.inner.classify(input)
        this.cache.set(key, structuredClone(result))
        if (this.cache.size > this.capacity) this.cache.delete(this.cache.keys().next().value!)
        return result
    }
}
