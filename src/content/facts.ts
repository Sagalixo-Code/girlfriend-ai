export function describeFact(key: string, value: string): string {
    const [head, ...rest] = key.split(".")
    switch (head) {
        case "home":
            return `vc mora em ${value}`
        case "job":
            return `vc trabalha ${value}`
        case "name":
            return `seu nome eh ${value}`
        case "birthday":
            return `seu aniversario eh ${value}`
        case "likes":
            return `vc gosta de ${value}`
        case "dislikes":
            return `vc nao gosta de ${value}`
        case "cor_favorita":
            return `sua cor favorita eh ${value}`
        case "comida_favorita":
            return `sua comida favorita eh ${value}`
        case "filme_favorito":
            return `seu filme ou serie favorito eh ${value}`
        case "musica_favorita":
            return `vc nao enjoa de ouvir ${value}`
        case "hobby":
            return `nas horas livres vc gosta de ${value}`
        case "animal_favorito":
            return `seu animal favorito eh ${value}`
        case "time":
            return `vc torce pra ${value}`
        case "sonho":
            return `seu maior sonho eh ${value}`
        case "note":
            return value
        case "reminder":
            return `lembrete: ${value}`
        case "outing":
            return `vc me contou que saiu: "${value}"`
        case "person":
            return `${rest.join(".")}: ${value}`
        case "pref":
            return rest[0] === "nickname" ? `te chamo de ${value}` : `emojis: ${value}`
        default:
            return `seu(sua) ${head.replace(/_/g, " ")} eh ${value}`
    }
}
