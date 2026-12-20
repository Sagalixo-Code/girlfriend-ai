import { cpSync, mkdirSync } from "node:fs"
mkdirSync("dist-desktop", { recursive: true })
cpSync("desktop/preload.cjs", "dist-desktop/preload.cjs")
cpSync("desktop/renderer", "dist-desktop/renderer", { recursive: true })
