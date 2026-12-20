import assert from "node:assert/strict"
import { test } from "node:test"
import { makeEmily } from "./helpers.js"

test("negation: 'nao vou sair' does not trigger jealousy; 'nao to bem' reads as feeling bad", async () => {
    const e = await makeEmily()
    await e.say("nao vou sair hoje")
    assert.equal(e.service.status().stats.jealousy, 0)
    await e.say("nao to bem")
    assert.ok(e.service.status().stats.affection > 70)
})

test("going out raises jealousy and opens a question that the next message answers", async () => {
    const e = await makeEmily()
    await e.say("vou sair com meus amigos")
    assert.equal(e.service.status().dialogue, "awaiting_answer")
    const reply = await e.say("com a Ana")
    assert.match(reply, /Ana/)
    assert.equal(e.service.status().dialogue, "idle")
    assert.ok((await e.memory.get("relationship", "person.Ana")))
})

test("explicit remember, then recall by question", async () => {
    const e = await makeEmily()
    await e.say("lembra que meu aniversario eh dia 10 de maio")
    assert.match(await e.say("qual meu aniversario?"), /10 de maio/)
})

test("passive learning is silent and later recalled", async () => {
    const e = await makeEmily()
    await e.say("eu moro em Recife")
    assert.equal((await e.memory.get("semantic", "home"))?.value, "Recife")
    assert.match(await e.say("onde eu moro?"), /Recife/)
})

test("overwriting needs confirmation; yes applies, no keeps the old value", async () => {
    const e = await makeEmily()
    await e.say("eu moro em Recife")
    await e.say("na verdade eu moro em Natal")
    assert.equal(e.service.status().dialogue, "awaiting_confirmation")
    assert.equal((await e.memory.get("semantic", "home"))?.value, "Recife")
    await e.say("talvez")
    assert.equal(e.service.status().dialogue, "awaiting_confirmation")
    await e.say("sim")
    assert.equal((await e.memory.get("semantic", "home"))?.value, "Natal")

    await e.say("na verdade eu moro em Lima")
    await e.say("mudei de ideia")
    assert.equal((await e.memory.get("semantic", "home"))?.value, "Natal")
    assert.equal(e.service.status().dialogue, "idle")
})

test("forgetting is destructive and always asks first", async () => {
    const e = await makeEmily()
    await e.say("eu moro em Recife")
    const ask = await e.say("esquece onde eu moro")
    assert.match(ask, /sim\/nao/)
    assert.ok(await e.memory.get("semantic", "home"))
    await e.say("sim")
    assert.equal(await e.memory.get("semantic", "home"), undefined)
})

test("'nao esquece' is not a forget command", async () => {
    const e = await makeEmily()
    await e.say("eu moro em Recife")
    await e.say("nao esquece de mim")
    assert.equal(e.service.status().dialogue, "idle")
    assert.ok(await e.memory.get("semantic", "home"))
})

test("reminder collects the missing time, then fires when due", async () => {
    const e = await makeEmily()
    assert.match(await e.say("me lembra de tomar remedio"), /quando/)
    assert.equal(e.service.status().dialogue, "collecting_information")
    assert.match(await e.say("daqui a 2 horas"), /combinado/)
    e.clock.advance(3 * 3600_000)
    assert.match(await e.say("oi"), /lembrete: tomar remedio/)
    assert.doesNotMatch(await e.say("oi"), /lembrete/)
})

test("pending confirmations expire after a few unrelated turns", async () => {
    const e = await makeEmily()
    await e.say("me chama de bebe")
    assert.equal(e.service.status().dialogue, "awaiting_confirmation")
    for (const m of ["oi", "tudo bem", "saudade", "beijo"]) await e.say(m)
    await e.say("sim")
    assert.equal(e.service.status().dialogue, "idle")
    assert.equal((await e.memory.get("relationship", "pref.nickname")), undefined)
})

test("emoji preference is applied after confirmation", async () => {
    const e = await makeEmily()
    await e.say("para de usar emoji")
    await e.say("sim")
    for (const m of ["te amo", "saudade", "oi", "beijo"]) assert.doesNotMatch(await e.say(m), /\p{Extended_Pictographic}/u)
})

test("clarification re-asks without losing the pending action", async () => {
    const e = await makeEmily()
    await e.say("me chama de bebe")
    assert.match(await e.say("como assim"), /bebe/)
    assert.equal(e.service.status().dialogue, "awaiting_confirmation")
})

test("repeating the same message gets a complaint", async () => {
    const e = await makeEmily()
    await e.say("kkk"); await e.say("kkk")
    assert.match(await e.say("kkk"), /repet|falou isso|brincadeira/)
})
