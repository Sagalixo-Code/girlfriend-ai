export interface Specification<T> {
    readonly name: string
    isSatisfiedBy(candidate: T): boolean
}

export function spec<T>(name: string, test: (candidate: T) => boolean): Specification<T> {
    return { name, isSatisfiedBy: test }
}

export function anyOf<T>(name: string, ...specs: Specification<T>[]): Specification<T> {
    return spec(name, (c) => specs.some((s) => s.isSatisfiedBy(c)))
}

export function allOf<T>(name: string, ...specs: Specification<T>[]): Specification<T> {
    return spec(name, (c) => specs.every((s) => s.isSatisfiedBy(c)))
}

export function not<T>(inner: Specification<T>): Specification<T> {
    return spec(`not ${inner.name}`, (c) => !inner.isSatisfiedBy(c))
}

export function failures<T>(candidate: T, specs: readonly Specification<T>[]): string[] {
    return specs.filter((s) => !s.isSatisfiedBy(candidate)).map((s) => s.name)
}
