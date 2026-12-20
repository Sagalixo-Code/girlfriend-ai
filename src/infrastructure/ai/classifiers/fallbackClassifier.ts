import type { Interpretation } from "../../../domain/conversation/intent.js"
import { type Logger, nullLogger } from "../../../shared/logger.js"
import type { ClassificationInput, IntentClassifier } from "./intentClassifier.js"

export class FallbackIntentClassifier implements IntentClassifier {
    readonly name: string

    constructor(
        private readonly primary: IntentClassifier,
        private readonly secondary: IntentClassifier,
        private readonly minConfidence = 0.4,
        private readonly logger: Logger = nullLogger
    ) {
        this.name = `${primary.name}>${secondary.name}`
    }

    async classify(input: ClassificationInput): Promise<Interpretation> {
        const first = await this.primary.classify(input)
        if (first.confidence >= this.minConfidence) return first
        try {
            const second = await this.secondary.classify(input)
            const useful = second.intents.length > 0 || second.commandRequests.length > 0 || second.confidence > first.confidence
            if (!useful) return first
            return { ...second, commandRequests: second.commandRequests.length ? second.commandRequests : first.commandRequests }
        } catch (error) {
            this.logger.warn(`${this.secondary.name} classifier failed; using ${this.primary.name} result`, error)
            return first
        }
    }
}
