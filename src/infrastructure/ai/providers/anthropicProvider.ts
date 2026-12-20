import type { ImageRequest, LlmProvider, LlmRequest, VisionProvider } from "./llmProvider.js"

export interface AnthropicOptions {
    apiKey: string
    model?: string
    baseUrl?: string
    timeoutMs?: number
    fetchImpl?: typeof fetch
}

export class AnthropicProvider implements LlmProvider, VisionProvider {
    readonly name = "anthropic"
    private readonly model: string
    private readonly baseUrl: string
    private readonly timeoutMs: number
    private readonly fetchImpl: typeof fetch

    constructor(private readonly options: AnthropicOptions) {
        this.model = options.model ?? "claude-haiku-5-5"
        this.baseUrl = options.baseUrl ?? "https://api.anthropic.com"
        this.timeoutMs = options.timeoutMs ?? 20000
        this.fetchImpl = options.fetchImpl ?? fetch
    }

    complete(request: LlmRequest): Promise<string> {
        return this.send(request, [{ type: "text", text: request.user }])
    }

    describeImage(request: ImageRequest): Promise<string> {
        return this.send(request, [
            { type: "image", source: { type: "base64", media_type: request.mediaType, data: request.imageBase64 } },
            { type: "text", text: request.user },
        ])
    }

    private async send(request: Pick<LlmRequest, "system" | "maxTokens" | "signal">, content: unknown[]): Promise<string> {
        const timeout = AbortSignal.timeout(this.timeoutMs)
        const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout
        const response = await this.fetchImpl(`${this.baseUrl}/v1/messages`, {
            method: "POST",
            signal,
            headers: { "content-type": "application/json", "x-api-key": this.options.apiKey, "anthropic-version": "2023-06-01" },
            body: JSON.stringify({
                model: this.model,
                max_tokens: request.maxTokens ?? 400,
                system: request.system,
                messages: [{ role: "user", content }],
            }),
        })
        if (!response.ok) throw new Error(`Anthropic API responded ${response.status}`)
        const body = (await response.json()) as { content?: Array<{ type: string; text?: string }> }
        const text = body.content?.filter((block) => block.type === "text").map((block) => block.text ?? "").join("")
        if (!text) throw new Error("Anthropic API returned no text")
        return text
    }
}
