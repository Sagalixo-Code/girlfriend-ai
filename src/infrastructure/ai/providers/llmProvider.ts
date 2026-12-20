export interface LlmRequest {
    system: string
    user: string
    maxTokens?: number
    signal?: AbortSignal
}

export interface LlmProvider {
    readonly name: string
    complete(request: LlmRequest): Promise<string>
}

export interface ImageRequest extends Omit<LlmRequest, "user"> {
    user: string
    imageBase64: string
    mediaType: "image/jpeg" | "image/png"
}

export interface VisionProvider {
    describeImage(request: ImageRequest): Promise<string>
}
