import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { createEmily, llmFromEnv } from "./composition.js"
import { runChat } from "./presentation/cli/chat.js"
import { createLogger } from "./shared/logger.js"

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..")
const debug = process.env.EMILY_DEBUG === "1"
const logger = createLogger(debug ? "debug" : "warn")
const userName = "loan"

const emily = await createEmily({
    dataDir: process.env.EMILY_DATA_DIR ?? join(root, "data"),
    llm: llmFromEnv(),
    logger,
    defaultUserName: userName,
})

await runChat(emily.service, { userName, fast: process.env.EMILY_FAST === "1" })
process.exit(0)
