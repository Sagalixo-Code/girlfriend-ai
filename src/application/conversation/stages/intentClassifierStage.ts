import type { IntentClassifier } from "../../../infrastructure/ai/classifiers/intentClassifier.js"
import type { Stage } from "../pipeline.js"
import type { TurnContext } from "../turnContext.js"

export class IntentClassifierStage implements Stage {
    readonly name = "IntentClassifier"
    constructor(private readonly classifier: IntentClassifier) {}

    skipWhen(ctx: TurnContext) {
        return ctx.handled
    }

    async handle(ctx: TurnContext, next: () => Promise<void>) {
        ctx.interpretation = await this.classifier.classify({ text: ctx.normalized, now: ctx.now })
        await next()
    }
}
