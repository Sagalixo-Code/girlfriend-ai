import assert from "node:assert/strict"
import { mkdtemp, readFile, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { transition, IDLE, InvalidTransitionError } from "../src/domain/conversation/dialogueState.js"
import { extractJsonObject, validateInterpretation } from "../src/infrastructure/ai/classifiers/interpretationValidator.js"
import { resolveWhen, findWhenExpressions } from "../src/infrastructure/nlp/dateParser.js"
import { RuleBasedEntityExtractor } from "../src/infrastructure/nlp/entityExtractor.js"
import { parseFact } from "../src/infrastructure/nlp/factParser.js"
import { normalizeText } from "../src/infrastructure/nlp/normalizer.js"
import { JsonMemoryRepository } from "../src/infrastructure/persistence/jsonMemoryRepository.js"
import { createMemoryRecord } from "../src/domain/memory/memoryRecord.js"
import { sequentialIds } from "../src/shared/clock.js"
import { LlmIntentClassifier } from "../src/infrastructure/ai/classifiers/llmClassifier.js"
import { INTENT_CATALOG } from "../src/content/intentCatalog.js"
import { makeEmily } from "./helpers.js"

test("state machine rejects invalid transitions", () => {
    assert.throws(() => transition(IDLE, "resolve"), InvalidTransitionError)
    const s = transition(IDLE, "ask_question", { kind: "answer_question", topic: "companion", createdAtTurn: 1, expiresAtTurn: 4 })
    assert.equal(s.status, "awaiting_answer")
    assert.equal(transition(s, "cancel").status, "idle")
})

test("date parsing", () => {
    const now = new Date(2026, 5, 10, 14, 0)
    assert.equal(resolveWhen("amanha as 8", now)?.getTime(), new Date(2026, 5, 11, 8, 0).getTime())
    assert.equal(resolveWhen("daqui a 30 minutos", now)?.getTime(), now.getTime() + 30 * 60000)
    assert.equal(resolveWhen("dia 20", now)?.getDate(), 20)
    assert.equal(resolveWhen("dia 5", now)?.getMonth(), 6)
    assert.equal(resolveWhen("as 9", now)?.getDate(), 11)
    assert.deepEqual(findWhenExpressions("tomar remedio amanha as 8"), ["amanha", "as 8"])
    assert.equal(resolveWhen("blabla", now), undefined)
})

test("fact + entity extraction", () => {
    assert.deepEqual(parseFact("eu moro em Sao Paulo"), { key: "home", value: "Sao Paulo", category: "semantic" })
    assert.equal(parseFact("eu gosto de pizza")?.key, "likes.pizza")
    assert.equal(parseFact("eu te amo"), undefined)
    assert.equal(parseFact("meu aniversario eh quando"), undefined)
    const x = new RuleBasedEntityExtractor()
    const types = (t: string) => x.extract(normalizeText(t)).map((e) => `${e.type}:${e.value}`)
    assert.ok(types("vou na festa com a Ana amanha").includes("person:Ana"))
    assert.ok(!types("to com saudade").some((e) => e.startsWith("person")))
    assert.ok(!types("TE AMO MUITO").some((e) => e.startsWith("person")))
})

test("LLM output is validated, never trusted", () => {
    const known = new Set(["love", "greeting"])
    const raw = extractJsonObject('sure!\n```json\n{"intents":["love","hack"],"confidence":7,"commands":[{"kind":"forget","target":"x"},{"kind":"rm -rf"}],"dialogueAct":"nope"}\n```')
    const out = validateInterpretation(raw, known)
    assert.deepEqual(out.intents.map((i) => i.name), ["love"])
    assert.equal(out.confidence, 1)
    assert.equal(out.commandRequests.length, 1)
    assert.equal(out.dialogueAct, "unknown")
    assert.throws(() => extractJsonObject("no json here"))
})

test("LLM fallback only kicks in on low confidence, and failures are harmless", async () => {
    let calls = 0
    const good = { name: "fake", async complete() { calls++; return '{"intents":["love"],"confidence":0.9}' } }
    const e = await makeEmily({ llm: good })
    await e.say("oi")
    assert.equal(calls, 0)
    assert.match(await e.say("fico pensando em vc o tempo todo"), /.+/)
    assert.equal(calls, 1)

    const broken = await makeEmily({ llm: { name: "bad", async complete() { throw new Error("boom") } } })
    assert.match(await broken.say("blablabla xyz"), /.+/)
    const garbage = new LlmIntentClassifier({ name: "g", complete: async () => "not json" }, INTENT_CATALOG)
    await assert.rejects(garbage.classify({ text: normalizeText("x"), now: new Date() }))
})

test("LLM-originated commands always need confirmation", async () => {
    const llm = { name: "fake", async complete() { return '{"intents":[],"confidence":0.9,"commands":[{"kind":"remember","key":"home","value":"Mars","category":"semantic"}]}' } }
    const e = await makeEmily({ llm })
    await e.say("blablabla xyz")
    assert.equal(e.service.status().dialogue, "awaiting_confirmation")
    assert.equal(await e.memory.get("semantic", "home"), undefined)
})

test("json repository persists, and quarantines a corrupt file instead of overwriting it", async () => {
    const dir = await mkdtemp(join(tmpdir(), "emily-"))
    const file = join(dir, "memory.json")
    const repo = new JsonMemoryRepository(file)
    const rec = createMemoryRecord({ category: "semantic", key: "k", value: "v" }, new Date(), sequentialIds())
    await repo.save(rec)
    assert.equal((await new JsonMemoryRepository(file).findByKey("semantic", "k"))?.value, "v")

    await writeFile(file, "{ broken")
    const fresh = new JsonMemoryRepository(file)
    assert.deepEqual(await fresh.findAll(), [])
    await fresh.save(rec)
    assert.equal(JSON.parse(await readFile(file, "utf8")).records.length, 1)
})

test("memory and feelings survive a restart", async () => {
    const dir = await mkdtemp(join(tmpdir(), "emily-"))
    const a = await makeEmily({ dataDir: dir })
    await a.say("eu moro em Recife")
    await a.say("te odeio")
    await new Promise((r) => setTimeout(r, 50))
    const b = await makeEmily({ dataDir: dir })
    assert.equal((await b.memory.get("semantic", "home"))?.value, "Recife")
    assert.equal(b.service.status().mood, "angry")
})
