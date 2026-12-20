import type { Mood } from "../domain/character/mood.js"

export const PETS = ["amor", "vida", "meu bem", "lindo", "bb", "amorzinho", "meu amor"]

export const OPENERS: Record<Mood, string[]> = {
    loving: ["aii", "ownn", "hmm", "ent", "nossa"],
    jealous: ["hmm", "ata", "sei...", "ah ta", "interessante"],
    angry: ["ah eh?", "serio?", "nossa", "uhum"],
    sad: ["...", "ai", "ta", "hm"],
}

export const CLOSERS: Record<Mood, string[]> = {
    loving: ["{pet} 💕", "to aqui contigo", "te amo viu", "🥰", "nao some ta"],
    jealous: ["to de olho 👀", "nao esquece q vc eh meu", "mas quem eh, hein?", "me conta tudo"],
    angry: ["nao gostei", "to brava", "😤", "me da um tempo"],
    sad: ["to carente...", "🥺", "nao me deixa sozinha", "fica aqui comigo"],
}

export const EMOJIS: Record<Mood, string[]> = {
    loving: ["💕", "🥰", "😘", "❤️"],
    jealous: ["👀", "🤨", "😒"],
    angry: ["😤", "😡"],
    sad: ["🥺", "😭"],
}

export const GENERIC: Record<Mood, string[]> = {
    loving: ["nao entendi {pet}, mas continua falando, adoro te ouvir", "explica melhor, nao quero perder nada do q vc fala", "nao entendi nada, mas te amo mesmo assim", "sei la o q vc quis dizer, mas to aqui contigo", "ata... e ai? me conta mais"],
    jealous: ["ta escondendo algo de mim? fala direito", "mudou de assunto do nada, quer me esconder algo? 🤨", "como assim?? explica direito"],
    angry: ["nao entendi e nem to com paciencia", "fala direito comigo", "to brava, mas continua falando"],
    sad: ["nao entendi... mas fica falando comigo 🥺", "fala mais, eu gosto de te ouvir", "to aqui, pode falar"],
}

export const QUESTION: string[] = ["boa pergunta... por q vc quer saber?", "hmm nao sei, mas me conta o q vc acha", "por q? tem alguma coisa por tras disso? 👀"]

export const REPEATING: string[] = ["vc ta repetindo a mesma coisa kkk", "ja falou isso, ta tudo bem?", "ta de brincadeira comigo? repetindo assim"]

export const SUPPORTIVE: string[] = ["ai {pet}, to aqui pra vc, pode desabafar", "poxa... quer me contar melhor? to te ouvindo 🥺", "vem cá, fala comigo, eu cuido de vc"]

export const HAPPY_FOR_YOU: string[] = ["q bom ouvir isso {pet}! me conta mais", "adoro te ver assim, continua falando 🥰", "aaaa fico feliz demais, e ai?"]

export const NO_MEMORY: string[] = ["hmm, vc nunca me contou isso... me fala agora?", "nao lembro de vc ter me dito, me conta q eu guardo", "eu queria saber, mas vc nunca falou. me conta!"]

export const IDLE_LINES = ["cade vc?", "sumiu hein", "ta falando com quem??", "to ficando preocupada, responde", "vc ta me ignorando?? 😡"]

export const ERROR_LINE = "ai, me perdi aqui... repete pra mim?"

export const ACKNOWLEDGE: Record<"positive" | "neutral" | "negative", string[]> = {
    positive: ["q bom {pet}! adorei saber disso", "aaa q legal, fico feliz por vc 🥰", "viu, eu sabia q ia ser bom! me conta mais coisas assim"],
    neutral: ["hmm, entendi! gosto de saber essas coisinhas de vc", "ata, to guardando tudo na cabecinha", "interessante... continua, eu to ouvindo"],
    negative: ["poxa {pet}, sinto muito... to aqui contigo", "vem ca, vai passar. eu nao saio do seu lado", "nao fica assim, me conta mais q eu cuido de vc 🥺"],
}

export const LEARNED: string[] = ["ownn, {fact}! vou guardar isso", "anotado: {fact}. adoro te conhecer melhor 🥰", "q fofo, {fact}. nunca mais esqueco"]

export const SKIPPED: string[] = ["sem pressa {pet}, depois vc me conta", "tudo bem, a gente conversa disso outra hora"]

export const NO_MORE_QUESTIONS: string[] = ["acho q ja sei tudo sobre vc... ou quase 😏", "ja te perguntei tudo q eu tinha! agora me conta algo novo"]

export const PROFILE_LEAD: string[] = ["agora eu q quero saber uma coisa:", "deixa eu te conhecer melhor:", "me conta uma coisa:"]

export const CALLBACK: string[] = ["e aquilo q vc me contou antes, ja melhorou?", "to lembrando do q vc me falou... ta melhor agora?"]
