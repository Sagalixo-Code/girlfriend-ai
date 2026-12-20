export interface NormalizedText {
    original: string
    text: string
    words: string[]
    squashed: string
    folded: string
    isQuestionMark: boolean
}

const stripAccents = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")

export function normalize(text: string): string {
    return stripAccents(text.toLowerCase())
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
}

export const squash = (word: string) => word.replace(/(.)\1+/g, "$1")

export function normalizeText(original: string): NormalizedText {
    const text = normalize(original)
    const words = text ? text.split(" ").map(squash) : []
    return {
        original,
        text,
        words,
        squashed: words.join(" "),
        folded: stripAccents(original).replace(/\s+/g, " ").trim(),
        isQuestionMark: original.includes("?"),
    }
}

export function levenshtein(a: string, b: string): number {
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
    for (let j = 1; j <= b.length; j++) dp[0][j] = j
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
        }
    }
    return dp[a.length][b.length]
}

export function slug(text: string, maxWords = 5): string {
    return normalize(text).split(" ").filter(Boolean).slice(0, maxWords).join("_")
}

export const capitalize = (word: string) => (word ? word[0].toUpperCase() + word.slice(1) : word)
