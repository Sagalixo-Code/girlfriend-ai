
const WEEKDAYS = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"]
const MONTHS = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]

const WHEN_PATTERNS: RegExp[] = [
    /\bdaqui a (?:\d+|um|uma|meia) (?:minutos?|min|horas?|h|dias?)\b/,
    /\bdepois de amanha\b/,
    /\b(?:amanha|hoje|ontem|agora)\b/,
    /\b(?:segunda|terca|quarta|quinta|sexta)(?: feira)?\b/,
    /\b(?:sabado|domingo)\b/,
    /\bdia \d{1,2}(?: de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))?\b/,
    /\bas \d{1,2}(?: ?h(?:oras?)?(?: ?\d{2})?| \d{2})?\b/,
    /\b(?:de|a) (?:manha|tarde|noite)\b/,
    /\bfim de semana\b/,
]

export function findWhenExpressions(normalized: string): string[] {
    const hits: Array<{ index: number; text: string }> = []
    const taken: Array<[number, number]> = []
    for (const pattern of WHEN_PATTERNS) {
        const re = new RegExp(pattern.source, "g")
        for (const match of normalized.matchAll(re)) {
            const start = match.index ?? 0
            const end = start + match[0].length
            if (taken.some(([s, e]) => start < e && end > s)) continue
            taken.push([start, end])
            hits.push({ index: start, text: match[0] })
        }
    }
    return hits.sort((a, b) => a.index - b.index).map((h) => h.text)
}

export function stripWhenExpressions(normalized: string): string {
    let result = normalized
    for (const expr of findWhenExpressions(normalized)) result = result.replace(expr, " ")
    return result.replace(/\s+/g, " ").trim()
}

const at = (base: Date, hour: number, minute = 0) => {
    const d = new Date(base)
    d.setHours(hour, minute, 0, 0)
    return d
}

export function resolveWhen(expressions: string, now: Date): Date | undefined {
    const text = expressions.trim()
    if (!text) return undefined

    const relative = text.match(/daqui a (\d+|um|uma|meia) (minutos?|min|horas?|h|dias?)/)
    if (relative) {
        const amountWord = relative[1]
        const amount = amountWord === "um" || amountWord === "uma" ? 1 : amountWord === "meia" ? 0.5 : Number(amountWord)
        const unit = relative[2]
        const ms = unit.startsWith("m") ? 60_000 : unit.startsWith("d") ? 86_400_000 : 3_600_000
        return new Date(now.getTime() + amount * ms)
    }

    let day: Date | undefined
    if (/depois de amanha/.test(text)) day = addDays(now, 2)
    else if (/amanha/.test(text)) day = addDays(now, 1)
    else if (/hoje|agora/.test(text)) day = new Date(now)
    else if (/\bfim de semana\b/.test(text)) day = addDays(now, (6 - now.getDay() + 7) % 7 || 7)
    else {
        const weekday = WEEKDAYS.findIndex((w) => new RegExp(`\\b${w}\\b`).test(text))
        const dayOfMonth = text.match(/dia (\d{1,2})(?: de (\w+))?/)
        if (weekday >= 0) day = addDays(now, ((weekday - now.getDay() + 6) % 7) + 1)
        else if (dayOfMonth) {
            const monthIndex = dayOfMonth[2] ? MONTHS.indexOf(dayOfMonth[2]) : -1
            const candidate = new Date(now)
            candidate.setHours(0, 0, 0, 0)
            candidate.setDate(Number(dayOfMonth[1]))
            if (monthIndex >= 0) candidate.setMonth(monthIndex)
            else if (candidate.getDate() < now.getDate()) candidate.setMonth(candidate.getMonth() + 1)
            day = candidate
        }
    }

    const clock = text.match(/\bas (\d{1,2})(?: ?h(?:oras?)?(?: ?(\d{2}))?| (\d{2}))?\b/)
    let hour: number | undefined
    let minute = 0
    if (clock) {
        hour = Number(clock[1])
        minute = Number(clock[2] ?? clock[3] ?? 0)
        if (/tarde|noite/.test(text) && hour < 12) hour += 12
    } else if (/manha/.test(text)) hour = 8
    else if (/tarde/.test(text)) hour = 15
    else if (/noite/.test(text)) hour = 20
    if (hour !== undefined && (hour > 23 || minute > 59)) return undefined

    if (!day && hour === undefined) return undefined
    if (!day) {
        const today = at(now, hour!, minute)
        return today.getTime() > now.getTime() ? today : addDays(today, 1)
    }
    return at(day, hour ?? 9, minute)
}

const addDays = (date: Date, days: number) => {
    const d = new Date(date)
    d.setDate(d.getDate() + days)
    return d
}

export const hasWhen = (normalized: string) => findWhenExpressions(normalized).length > 0
