export interface ProfileQuestion {
    key: string
    question: string
}

export const PROFILE_QUESTIONS: readonly ProfileQuestion[] = [
    { key: "cor_favorita", question: "qual sua cor favorita?" },
    { key: "comida_favorita", question: "qual sua comida favorita?" },
    { key: "filme_favorito", question: "qual seu filme ou serie favorito?" },
    { key: "musica_favorita", question: "qual musica vc nao enjoa de ouvir?" },
    { key: "hobby", question: "o q vc mais gosta de fazer nas horas livres?" },
    { key: "animal_favorito", question: "qual seu animal favorito?" },
    { key: "time", question: "vc torce pra algum time?" },
    { key: "sonho", question: "qual eh o seu maior sonho?" },
]

export const nextProfileQuestion = (known: ReadonlySet<string>): ProfileQuestion | undefined => PROFILE_QUESTIONS.find((q) => !known.has(q.key))
