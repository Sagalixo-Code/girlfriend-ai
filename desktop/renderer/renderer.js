const girl = document.getElementById("girl")
const sprite = document.getElementById("sprite")
const fallback = document.getElementById("fallback")
const bubble = document.getElementById("bubble")
const chat = document.getElementById("chat")
const input = document.getElementById("input")

const MOODS = ["loving", "jealous", "angry", "sad"]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const found = new Set()
function probe(name) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => { found.add(name); resolve() }
    img.onerror = () => resolve()
    img.src = `../../assets/sprites/${name}.png`
  })
}

const FACES = {
  loving:  { mouth: "M88 128 Q100 140 112 128", brow: 0, cheek: .55 },
  jealous: { mouth: "M90 132 Q100 126 110 132", brow: 3, cheek: .2 },
  angry:   { mouth: "M90 134 Q100 124 110 134", brow: 6, cheek: .1 },
  sad:     { mouth: "M90 134 Q100 126 110 134", brow: -3, cheek: .15 },
}
function drawFallback(mood, talking) {
  const f = FACES[mood] || FACES.loving
  const mouth = talking ? `<ellipse cx="100" cy="132" rx="7" ry="6" fill="#b3405e"/>` : `<path d="${f.mouth}" stroke="#b3405e" stroke-width="3" fill="none" stroke-linecap="round"/>`
  fallback.innerHTML = `
  <svg viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg">
    <path d="M62 150 h76 l10 72 h-96z" fill="#e9779c"/><path d="M85 150 h30 l-6 20 h-18z" fill="#fff"/>
    <rect x="76" y="218" width="16" height="18" rx="6" fill="#fde0cf"/><rect x="108" y="218" width="16" height="18" rx="6" fill="#fde0cf"/>
    <path d="M38 80 Q30 170 52 175 Q60 120 60 80z" fill="#6b3f8f"/><path d="M162 80 Q170 170 148 175 Q140 120 140 80z" fill="#6b3f8f"/>
    <circle cx="100" cy="95" r="58" fill="#fde0cf"/>
    <path d="M42 92 Q44 32 100 32 Q156 32 158 92 Q140 58 100 62 Q60 58 42 92z" fill="#7d4ba3"/>
    <path d="M70 62 Q82 80 100 64 Q116 82 130 62" fill="#7d4ba3"/>
    <circle cx="68" cy="30" r="9" fill="#ff9fc0"/><circle cx="132" cy="30" r="9" fill="#ff9fc0"/>
    <g>
      <ellipse cx="76" cy="100" rx="9" ry="12" fill="#3b2352"/><ellipse cx="124" cy="100" rx="9" ry="12" fill="#3b2352"/>
      <circle cx="79" cy="96" r="4" fill="#fff"/><circle cx="127" cy="96" r="4" fill="#fff"/>
      <path d="M62 ${84 - f.brow} l26 ${f.brow}" stroke="#4a2c63" stroke-width="3" stroke-linecap="round"/>
      <path d="M138 ${84 - f.brow} l-26 ${f.brow}" stroke="#4a2c63" stroke-width="3" stroke-linecap="round"/>
    </g>
    <ellipse cx="60" cy="118" rx="9" ry="5" fill="#ff8fab" opacity="${f.cheek}"/><ellipse cx="140" cy="118" rx="9" ry="5" fill="#ff8fab" opacity="${f.cheek}"/>
    ${mouth}
  </svg>`
}

let mood = "loving"
let talking = false
function render() {
  const key = [talking ? "talk" : null, mood, "idle"].find((n) => n && found.has(n))
  if (key) {
    sprite.src = `../../assets/sprites/${key}.png`
    sprite.classList.remove("hidden"); fallback.classList.add("hidden")
  } else {
    sprite.classList.add("hidden"); fallback.classList.remove("hidden")
    drawFallback(mood, talking)
  }
  girl.classList.toggle("talking", talking)
}

let hideTimer
async function speak(lines) {
  for (const line of lines) {
    clearTimeout(hideTimer)
    bubble.textContent = ""
    bubble.classList.remove("hidden")
    talking = true; render()
    for (const ch of line) { bubble.textContent += ch; await sleep(22) }
    talking = false; render()
    await sleep(Math.min(3500, 900 + line.length * 40))
  }
  hideTimer = setTimeout(() => bubble.classList.add("hidden"), 6000)
}
function handle(payload) {
  if (MOODS.includes(payload.mood)) mood = payload.mood
  render()
  speak(payload.lines)
}

function interactive(on) { window.emily.setInteractive(on) }
for (const el of [girl, chat, bubble]) {
  el.addEventListener("mouseenter", () => interactive(true))
  el.addEventListener("mouseleave", () => { if (chat.classList.contains("hidden")) interactive(false) })
}
function openChat() {
  chat.classList.remove("hidden"); document.body.classList.add("chatting")
  interactive(true); input.focus()
}
function closeChat() {
  chat.classList.add("hidden"); document.body.classList.remove("chatting")
  input.value = ""; interactive(false)
}
girl.addEventListener("click", () => (chat.classList.contains("hidden") ? openChat() : closeChat()))
girl.addEventListener("contextmenu", (e) => { e.preventDefault(); window.emily.menu() })
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeChat() })

chat.addEventListener("submit", async (e) => {
  e.preventDefault()
  const text = input.value.trim()
  if (!text) return
  input.value = ""
  input.disabled = true
  try { handle(await window.emily.send(text)) } finally { input.disabled = false; input.focus() }
})

window.emily.onSay(handle)

Promise.all(["idle", "talk", ...MOODS].map(probe)).then(render)
render()
