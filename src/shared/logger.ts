export interface Logger {
    debug(message: string, data?: unknown): void
    info(message: string, data?: unknown): void
    warn(message: string, data?: unknown): void
    error(message: string, data?: unknown): void
}

export const nullLogger: Logger = { debug() {}, info() {}, warn() {}, error() {} }

const LEVELS = ["debug", "info", "warn", "error"] as const
type Level = (typeof LEVELS)[number]

export function createLogger(minLevel: Level, write: (line: string) => void = (l) => process.stderr.write(l + "\n")): Logger {
    const min = LEVELS.indexOf(minLevel)
    const make = (level: Level) => (message: string, data?: unknown) => {
        if (LEVELS.indexOf(level) < min) return
        const suffix = data === undefined ? "" : " " + safeStringify(data)
        write(`[${level}] ${message}${suffix}`)
    }
    return { debug: make("debug"), info: make("info"), warn: make("warn"), error: make("error") }
}

function safeStringify(data: unknown): string {
    if (data instanceof Error) return data.message
    try {
        return JSON.stringify(data)
    } catch {
        return String(data)
    }
}
