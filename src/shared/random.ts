export interface Random {
    next(): number
}

export const systemRandom: Random = { next: () => Math.random() }

export function seededRandom(seed: number): Random {
    let a = seed >>> 0
    return {
        next() {
            a = (a + 0x6d2b79f5) >>> 0
            let t = a
            t = Math.imul(t ^ (t >>> 15), t | 1)
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296
        },
    }
}

export class Picker {
    private readonly recent: string[] = []

    constructor(
        private readonly random: Random,
        private readonly memorySize = 10
    ) {}

    chance(p: number): boolean {
        return this.random.next() < p
    }

    int(maxExclusive: number): number {
        return Math.floor(this.random.next() * maxExclusive)
    }

    pick(list: readonly string[]): string {
        const fresh = list.filter((item) => !this.recent.includes(item))
        const pool = fresh.length ? fresh : list
        const choice = pool[this.int(pool.length)]
        this.recent.push(choice)
        if (this.recent.length > this.memorySize) this.recent.shift()
        return choice
    }
}
