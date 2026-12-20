import type { Interpretation } from "../../../domain/conversation/intent.js"
import type { NormalizedText } from "../../nlp/normalizer.js"

export interface ClassificationInput {
    text: NormalizedText
    now: Date
}

export interface IntentClassifier {
    readonly name: string
    classify(input: ClassificationInput): Promise<Interpretation>
}
