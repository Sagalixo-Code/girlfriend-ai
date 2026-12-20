export type CommandType = "remember" | "update_memory" | "delete_memory" | "create_reminder" | "set_preference"

export interface CommandSummary {
    type: CommandType
    key?: string
    value?: string
    previousValue?: string
    items?: Array<{ key: string; value: string }>
    what?: string
    when?: string
    preference?: "nickname" | "emoji"
}
