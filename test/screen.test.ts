import assert from "node:assert/strict"
import { test } from "node:test"
import { ScreenAdvisor } from "../src/application/screen/screenAdvisor.js"
import { AnthropicProvider } from "../src/infrastructure/ai/providers/anthropicProvider.js"

test("screen advisor trims the model output into at most 3 short lines", async () => {
    const advisor = new ScreenAdvisor({ describeImage: async () => "- 1) faz uma pausa\n\n* revisa o erro vermelho\nterceira\nquarta" })
    assert.deepEqual(await advisor.advise("AAA"), ["faz uma pausa", "revisa o erro vermelho", "terceira"])
    await assert.rejects(new ScreenAdvisor(undefined).advise("x"))
})

test("anthropic adapter sends the screenshot as a base64 image block", async () => {
    let body: any
    const fetchImpl = (async (_url: string, init: RequestInit) => {
        body = JSON.parse(String(init.body))
        return new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }] }), { status: 200 })
    }) as unknown as typeof fetch
    const provider = new AnthropicProvider({ apiKey: "k", fetchImpl })
    assert.equal(await provider.describeImage({ system: "s", user: "u", imageBase64: "QUJD", mediaType: "image/jpeg" }), "ok")
    assert.equal(body.messages[0].content[0].type, "image")
    assert.equal(body.messages[0].content[0].source.data, "QUJD")
})
