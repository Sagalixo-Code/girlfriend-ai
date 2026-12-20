import { join } from "node:path"
import { ActionRouter } from "./application/commands/actionRouter.js"
import { CommandFactory } from "./application/commands/commandFactory.js"
import { CommandHandler } from "./application/commands/commandHandler.js"
import { requiresConfirmation } from "./application/commands/confirmationPolicy.js"
import { ConversationService } from "./application/conversation/conversationService.js"
import { DialogueManager } from "./application/conversation/dialogueManager.js"
import { Pipeline } from "./application/conversation/pipeline.js"
import { createSession } from "./application/conversation/session.js"
import { ContextResolver } from "./application/conversation/stages/contextResolver.js"
import { DialogueResolver } from "./application/conversation/stages/dialogueResolver.js"
import { EntityExtractorStage } from "./application/conversation/stages/entityExtractorStage.js"
import { IntentClassifierStage } from "./application/conversation/stages/intentClassifierStage.js"
import { MemoryProcessor } from "./application/conversation/stages/memoryProcessor.js"
import { MessageNormalizer } from "./application/conversation/stages/messageNormalizer.js"
import { ResponseGenerator } from "./application/conversation/stages/responseGenerator.js"
import { StateUpdater } from "./application/conversation/stages/stateUpdater.js"
import { MemoryService } from "./application/memory/memoryService.js"
import { INTENT_CATALOG } from "./content/intentCatalog.js"
import { INITIAL_STATS } from "./domain/character/mood.js"
import { type PersonalityPolicy, defaultPersonality } from "./domain/character/personalityPolicy.js"
import { type DomainEvent, replayStats } from "./domain/events.js"
import { FallbackIntentClassifier } from "./infrastructure/ai/classifiers/fallbackClassifier.js"
import type { IntentClassifier } from "./infrastructure/ai/classifiers/intentClassifier.js"
import { LlmIntentClassifier } from "./infrastructure/ai/classifiers/llmClassifier.js"
import { RuleBasedIntentClassifier } from "./infrastructure/ai/classifiers/ruleBasedClassifier.js"
import { AnthropicProvider } from "./infrastructure/ai/providers/anthropicProvider.js"
import type { LlmProvider } from "./infrastructure/ai/providers/llmProvider.js"
import { CachingClassifier, LoggingClassifier } from "./infrastructure/decorators/classifierDecorators.js"
import { CachingMemoryRepository, LoggingMemoryRepository } from "./infrastructure/decorators/repositoryDecorators.js"
import { RuleBasedEntityExtractor } from "./infrastructure/nlp/entityExtractor.js"
import { InMemoryMemoryRepository } from "./infrastructure/persistence/inMemoryMemoryRepository.js"
import { JsonMemoryRepository } from "./infrastructure/persistence/jsonMemoryRepository.js"
import { type EventStore, InMemoryEventStore, JsonlEventStore } from "./infrastructure/persistence/eventStore.js"
import type { MemoryRepository } from "./infrastructure/persistence/memoryRepository.js"
import { RoutingMemoryRepository } from "./infrastructure/persistence/routingMemoryRepository.js"
import { type Clock, type IdGenerator, systemClock, uuidGenerator } from "./shared/clock.js"
import { type Logger, nullLogger } from "./shared/logger.js"
import { createEventBus } from "./shared/eventBus.js"
import { type Random, Picker, systemRandom } from "./shared/random.js"

export interface EmilyOptions {
    dataDir?: string
    llm?: LlmProvider
    logger?: Logger
    clock?: Clock
    ids?: IdGenerator
    random?: Random
    policy?: PersonalityPolicy
    defaultUserName?: string
}

export async function createEmily(options: EmilyOptions = {}) {
    const logger = options.logger ?? nullLogger
    const clock = options.clock ?? systemClock
    const ids = options.ids ?? uuidGenerator
    const policy = options.policy ?? defaultPersonality
    const defaultUserName = options.defaultUserName ?? "loan"
    const picker = new Picker(options.random ?? systemRandom)

    const bus = createEventBus<DomainEvent>((error) => logger.error("event observer failed", error))
    const eventStore: EventStore = options.dataDir ? new JsonlEventStore(join(options.dataDir, "events.jsonl"), logger) : new InMemoryEventStore()
    bus.subscribe("*", (event) => void eventStore.append(event))
    bus.subscribe("*", (event) => logger.debug(`event ${event.type}`))

    const persistent: MemoryRepository = options.dataDir ? new CachingMemoryRepository(new JsonMemoryRepository(join(options.dataDir, "memory.json"), logger)) : new InMemoryMemoryRepository()
    const repository = new LoggingMemoryRepository(new RoutingMemoryRepository({ working: new InMemoryMemoryRepository() }, persistent), logger)
    const memory = new MemoryService(repository, bus, clock, ids)

    const commands = new CommandHandler({ memory, clock }, requiresConfirmation, bus, clock, logger)
    const factory = new CommandFactory(memory, clock, ids, policy.autoRememberMinConfidence)
    const dialogue = new DialogueManager(bus, clock, policy.pendingTtlTurns)
    const router = new ActionRouter(factory, commands, dialogue)

    const rules = new RuleBasedIntentClassifier(INTENT_CATALOG)
    const classifier: IntentClassifier = new LoggingClassifier(
        options.llm ? new FallbackIntentClassifier(rules, new CachingClassifier(new LlmIntentClassifier(options.llm, INTENT_CATALOG)), 0.4, logger) : rules,
        logger
    )
    const extractor = new RuleBasedEntityExtractor()

    const pipeline = new Pipeline([
        new MessageNormalizer(),
        new DialogueResolver(dialogue, commands, factory, router, extractor, memory),
        new IntentClassifierStage(classifier),
        new EntityExtractorStage(extractor),
        new ContextResolver(INTENT_CATALOG, memory, policy),
        new MemoryProcessor(memory, router, logger),
        new ResponseGenerator(INTENT_CATALOG, policy, picker, (turn) => ({ createdAtTurn: turn, expiresAtTurn: turn + policy.pendingTtlTurns })),
        new StateUpdater(dialogue, commands, memory, bus, clock, ids),
    ])

    const stats = replayStats(await eventStore.readAll(), INITIAL_STATS)
    const session = createSession(stats, policy.moodOf(stats))

    const service = new ConversationService({ pipeline, session, policy, memory, bus, clock, ids, logger, defaultUserName })
    return { service, memory, commands, bus, eventStore, session }
}

export type Emily = Awaited<ReturnType<typeof createEmily>>

export function llmFromEnv(env: NodeJS.ProcessEnv = process.env): LlmProvider | undefined {
    if (env.EMILY_LLM === "off" || !env.ANTHROPIC_API_KEY) return undefined
    return new AnthropicProvider({ apiKey: env.ANTHROPIC_API_KEY, model: env.EMILY_LLM_MODEL })
}
