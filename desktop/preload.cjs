const { contextBridge, ipcRenderer } = require("electron")

contextBridge.exposeInMainWorld("emily", {
    send: (text) => ipcRenderer.invoke("emily:send", text),
    onSay: (callback) => ipcRenderer.on("emily:say", (_event, payload) => callback(payload)),
    setInteractive: (value) => ipcRenderer.send("emily:interactive", value),
    menu: () => ipcRenderer.send("emily:menu"),
})
