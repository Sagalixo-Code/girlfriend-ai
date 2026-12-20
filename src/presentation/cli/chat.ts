import readline from "node:readline"
import type { ConversationService } from "../../application/conversation/conversationService.js"
import { normalize } from "../../infrastructure/nlp/normalizer.js"

export interface ChatOptions {
    userName: string
    fast: boolean
    idleMs?: number
    input?: NodeJS.ReadableStream
    output?: NodeJS.WritableStream
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms))

export function runChat(service: ConversationService, options: ChatOptions): Promise<void> {
    const out = options.output ?? process.stdout
    const write = (text: string) => out.write(text)
    const chat = readline.createInterface({ input: options.input ?? process.stdin, output: out, prompt: `${options.userName}: ` })

    let idleTimer: NodeJS.Timeout | undefined
    const resetIdleTimer = () => {
        if (options.fast) return
        clearTimeout(idleTimer)
        idleTimer = setTimeout(async () => {
            const line = await service.idleNudge()
            write(`\r\x1b[Kemily: ${line}\n\n`)
            chat.prompt(true)
            resetIdleTimer()
        }, options.idleMs ?? 60000)
    }

    async function say(parts: string[]) {
        for (const part of parts) {
            if (!options.fast) {
                write("emily esta digitando...")
                await sleep(Math.min(2000, 400 + part.length * 30))
                write("\r\x1b[K")
            }
            write(`emily: ${part}\n`)
        }
        write("\n")
    }

    async function printStatus() {
        const { mood, stats, dialogue } = service.status()
        write(`\n[status] humor: ${mood} | carinho: ${Math.round(stats.affection)} | ciumes: ${Math.round(stats.jealousy)} | raiva: ${Math.round(stats.anger)} | dialogo: ${dialogue}\n\n`)
    }

    async function printMemories() {
        const records = await service.memories()
        write(records.length ? "\n[memoria]\n" + records.map((r) => `  ${r.category}/${r.key}: ${r.value}`).join("\n") + "\n\n" : "\n[memoria] ainda nao sei nada sobre vc\n\n")
    }

    write("=== Emily Chat ===\n")
    write("Type 'exit' to leave. '/status' shows her mood, '/memory' shows what she remembers.\n\n")
    chat.prompt()
    resetIdleTimer()

    let queue: Promise<void> = Promise.resolve()
    chat.on("line", (input: string) => {
        queue = queue.then(async () => {
            const msg = input.trim()
            clearTimeout(idleTimer)

            if (["exit", "sair"].includes(normalize(msg))) {
                await say(["ja vai?? ta bom... mas volta logo senao eu vou atras de vc 💔"])
                chat.close()
                return
            }
            if (msg === "/status") await printStatus()
            else if (msg === "/memory") await printMemories()
            else if (msg) await say(await service.handle(msg))

            chat.prompt()
            resetIdleTimer()
        })
    })

    return new Promise((resolve) => {
        chat.on("close", () => {
            clearTimeout(idleTimer)
            queue.then(resolve)
        })
    })
}
