import { normalizeText } from "../../../infrastructure/nlp/normalizer.js"
import type { Stage } from "../pipeline.js"

export class MessageNormalizer implements Stage {
    readonly name = "MessageNormalizer"
    async handle(ctx: Parameters<Stage["handle"]>[0], next: () => Promise<void>) {
        ctx.normalized = normalizeText(ctx.message.text)
        await next()
    }
}
