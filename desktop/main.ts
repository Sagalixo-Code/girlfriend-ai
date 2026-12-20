import { join } from "node:path"
import { readFileSync } from "node:fs"
import { BrowserWindow, Menu, app, desktopCapturer, ipcMain, screen } from "electron"
import { ScreenAdvisor } from "../src/application/screen/screenAdvisor.js"
import { AnthropicProvider } from "../src/infrastructure/ai/providers/anthropicProvider.js"
import { createEmily, llmFromEnv } from "../src/composition.js"
import type { ConversationService } from "../src/application/conversation/conversationService.js"
import { createLogger } from "../src/shared/logger.js"

const WIDTH = 380
const HEIGHT = 460
const MARGIN = 12
const IDLE_MS = 90_000

let window: BrowserWindow | undefined
let service: ConversationService | undefined
let idleTimer: NodeJS.Timeout | undefined
let advisor = new ScreenAdvisor(undefined)

function apiKey(): string | undefined {
    if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY
    for (const dir of [process.cwd(), join(__dirname, ".."), app.getPath("userData")]) {
        try {
            const key = readFileSync(join(dir, "anthropic-key.txt"), "utf8").trim()
            if (key) return key
        } catch {}
    }
    return undefined
}

async function lookAtScreen(): Promise<string[]> {
    if (!advisor.available) return ["pra eu ver sua tela preciso da chave da API: cria o arquivo anthropic-key.txt na pasta da Emily com a chave dentro 🥺"]
    const display = screen.getPrimaryDisplay()
    const scale = Math.min(1, 1600 / display.size.width)
    const sources = await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: { width: Math.round(display.size.width * scale), height: Math.round(display.size.height * scale) },
    })
    const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[0]
    if (!source) return ["nao consegui ver sua tela agora 😕"]
    try {
        return await advisor.advise(source.thumbnail.toJPEG(70).toString("base64"))
    } catch {
        return ["tentei olhar sua tela mas deu erro, confere a chave da API e a internet 😕"]
    }
}

const LOOK_AT_SCREEN = /\b(olha|olhe|ve|veja|confere)\b.*\b(tela|monitor)\b/i
const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "")

const reply = (lines: string[]) => ({ lines, mood: service!.status().mood })

function scheduleIdle() {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(async () => {
        if (!service || !window) return
        window.webContents.send("emily:say", reply([await service.idleNudge()]))
        scheduleIdle()
    }, IDLE_MS)
}

async function start() {
    const emily = await createEmily({
        dataDir: join(app.getPath("userData"), "data"),
        llm: llmFromEnv() ?? undefined,
        logger: createLogger("warn"),
        defaultUserName: "amor",
    })
    service = emily.service
    const key = apiKey()
    advisor = new ScreenAdvisor(key ? new AnthropicProvider({ apiKey: key, model: process.env.EMILY_VISION_MODEL ?? "claude-sonnet-5-5" }) : undefined)

    const { workArea } = screen.getPrimaryDisplay()
    window = new BrowserWindow({
        width: WIDTH,
        height: HEIGHT,
        x: workArea.x + workArea.width - WIDTH - MARGIN,
        y: workArea.y + workArea.height - HEIGHT - MARGIN,
        transparent: true,
        frame: false,
        resizable: false,
        hasShadow: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false },
    })
    window.setAlwaysOnTop(true, "screen-saver")
    window.setIgnoreMouseEvents(true, { forward: true })
    await window.loadFile(join(__dirname, "renderer", "index.html"))

    ipcMain.handle("emily:send", async (_e, text: unknown) => {
        if (typeof text !== "string" || !text.trim()) return reply([])
        scheduleIdle()
        if (LOOK_AT_SCREEN.test(fold(text))) return reply(await lookAtScreen())
        return reply(await service!.handle(text.trim().slice(0, 500)))
    })
    ipcMain.on("emily:interactive", (_e, interactive: boolean) => {
        window?.setIgnoreMouseEvents(!interactive, { forward: true })
    })
    ipcMain.on("emily:menu", () => {
        Menu.buildFromTemplate([
            {
                label: "Olhar minha tela",
                click: async () => {
                    window?.webContents.send("emily:say", reply(["deixa eu ver... 👀"]))
                    window?.webContents.send("emily:say", reply(await lookAtScreen()))
                },
            },
            { type: "separator" },
            { label: "Sair", click: () => app.quit() },
        ]).popup({ window })
    })
    scheduleIdle()
}

const lock = app.requestSingleInstanceLock()
if (!lock) app.quit()
else {
    app.whenReady().then(start)
    app.on("window-all-closed", () => app.quit())
}
