import User from '../models/user.js'

export const MAX_NOME = 60

// "Ana@X.com" e "ana@x.com" são o mesmo e-mail
export const semDiferenciarMaiusculas = { locale: 'en', strength: 2 }

export function normalizarEmail(email){
    return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

export async function acharPorEmail(valor) {
    const email = normalizarEmail(valor)
    if (!email) return null
    // contas antigas podem ter o e-mail guardado com maiúsculas
    return await User.findOne({ email })
        ?? await User.findOne({ email }).collation(semDiferenciarMaiusculas)
}

// "joao" encontra "João": cada vogal (e o c) aceita as versões com acento
const ACENTOS = { a: '[aáàâãä]', e: '[eéèêë]', i: '[iíìîï]', o: '[oóòôõö]', u: '[uúùûü]', c: '[cç]' }

/** Procura o texto em qualquer parte, sem ligar para acento; símbolos valem como texto. */
export function regexDeBusca(texto) {
    const semAcento = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const seguro = semAcento.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(seguro.replace(/[aeiouc]/g, (letra) => ACENTOS[letra]), 'i')
}
