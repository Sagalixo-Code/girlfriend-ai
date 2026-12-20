export const NEGATORS: ReadonlySet<string> = new Set(["nao", "nunca", "jamais", "nem", "sem"])

export function isNegatedAt(words: readonly string[], index: number, window = 2): boolean {
    for (let i = Math.max(0, index - window); i < index; i++) {
        if (NEGATORS.has(words[i])) return true
    }
    return false
}

export const hasNegation = (words: readonly string[]) => words.some((w) => NEGATORS.has(w))
