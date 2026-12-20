import assert from "node:assert/strict"
import { test } from "node:test"
import { makeEmily } from "./helpers.js"

test("'me pergunta' starts a profile question and the answer is learned and recalled", async () => {
    const e = await makeEmily()
    assert.match(await e.say("me pergunta alguma coisa"), /cor favorita/)
    assert.equal(e.service.status().dialogue, "awaiting_answer")
    assert.match(await e.say("azul"), /azul/)
    assert.equal((await e.memory.get("semantic", "cor_favorita"))?.value, "azul")
    assert.match(await e.say("qual minha cor favorita?"), /azul/)
    assert.match(await e.say("me pergunta mais uma"), /comida favorita/)
})

test("feeling bad asks why, remembers the reason and follows up on the next greeting", async () => {
    const e = await makeEmily()
    await e.say("to triste")
    assert.equal(e.service.status().dialogue, "awaiting_answer")
    assert.match(await e.say("briguei com meu chefe no trabalho hoje"), /.+/)
    assert.ok(await e.memory.get("episodic", "topic.reason"))
    assert.match(await e.say("oi"), /melhorou|ta melhor/)
    assert.equal(await e.memory.get("episodic", "topic.reason"), undefined)
})

test("replies use what she knows about the user, and skip them when she doesn't", async () => {
    const e = await makeEmily()
    for (let i = 0; i < 8; i++) assert.doesNotMatch(await e.say(`to com fome ${i}`), /\{|undefined/)
    await e.say("eu gosto de pizza")
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) seen.add(await e.say(`to com fome ${i}`))
    assert.ok([...seen].some((r) => /pizza/i.test(r)))
})

test("a short reply is not swallowed as an answer to a detail question", async () => {
    const e = await makeEmily()
    await e.say("tudo bem?")
    const reply = await e.say("te amo")
    assert.match(reply, /amo|adoro|so vc|doer|MEU|meu/i)
})

test("jokes, goodbye and family are understood", async () => {
    const e = await makeEmily()
    assert.match(await e.say("conta uma piada"), /\?|!|🦆|📘|🍅|🌊|💻|😂|ervilha/)
    assert.match(await e.say("tchau"), /tchau|vai|volta|msg|saudade|sozinha|some/)
    assert.match(await e.say("minha mae ta doente"), /.+/)
})
