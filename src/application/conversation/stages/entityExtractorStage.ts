import type { Entity } from "../../../domain/conversation/intent.js"
import type { EntityExtractor } from "../../../infrastructure/nlp/entityExtractor.js"
import type { Stage } from "../pipeline.js"
import type { TurnContext } from "../turnContext.js"

export class EntityExtractorStage implements Stage {
    readonly name = "EntityExtractor"
    constructor(private readonly extractor: EntityExtractor) {}

    skipWhen(ctx: TurnContext) {
        return ctx.handled
    }

    async handle(ctx: TurnContext, next: () => Promise<void>) {
        const merged = new Map<string, Entity>()
        for (const entity of [...ctx.interpretation.entities, ...this.extractor.extract(ctx.normalized)]) {
            const key = `${entity.type}:${entity.value.toLowerCase()}`
            const existing = merged.get(key)
            if (!existing || existing.confidence < entity.confidence) merged.set(key, { ...existing, ...entity })
        }
        ctx.entities = [...merged.values()]
        ctx.interpretation = { ...ctx.interpretation, entities: ctx.entities }
        await next()
    }
}
