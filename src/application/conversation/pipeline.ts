import type { TurnContext } from "./turnContext.js"

export interface Stage {
    readonly name: string
    skipWhen?(ctx: TurnContext): boolean
    handle(ctx: TurnContext, next: () => Promise<void>): Promise<void>
}

export class Pipeline {
    constructor(private readonly stages: readonly Stage[]) {}

    run(ctx: TurnContext): Promise<void> {
        const dispatch = async (index: number): Promise<void> => {
            const stage = this.stages[index]
            if (!stage) return
            if (stage.skipWhen?.(ctx)) return dispatch(index + 1)
            await stage.handle(ctx, () => dispatch(index + 1))
        }
        return dispatch(0)
    }
}
