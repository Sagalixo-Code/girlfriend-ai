import { createEmily } from "../src/composition.js"
import { fixedClock, sequentialIds } from "../src/shared/clock.js"
import { seededRandom } from "../src/shared/random.js"
import type { LlmProvider } from "../src/infrastructure/ai/providers/llmProvider.js"

export async function makeEmily(opts: { llm?: LlmProvider; dataDir?: string; start?: Date } = {}) {
    const clock = fixedClock(opts.start ?? new Date(2026, 5, 10, 14, 0, 0))
    const emily = await createEmily({ clock, ids: sequentialIds(), random: seededRandom(7), llm: opts.llm, dataDir: opts.dataDir })
    const say = async (text: string) => (await emily.service.handle(text)).join(" | ")
    return { ...emily, clock, say }
}
