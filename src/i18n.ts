import { EN, PT } from './i18n.dict'

export type Lang = 'es' | 'en' | 'pt'

const preferred = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || ['es-AR']

/** The phone's first language Split speaks: Spanish (as spoken in Argentina), English or Portuguese. Anything else gets English. */
export const LANG: Lang = (() => {
  for (const l of preferred) {
    const base = l.slice(0, 2).toLowerCase()
    if (base === 'es' || base === 'en' || base === 'pt') return base
  }
  return 'en'
})()

/** Full locale for numbers and dates, e.g. es-AR, en-GB, pt-BR (the language alone is filled in with its main country). */
export const LOCALE = (() => {
  const exact = preferred.find((l) => l.slice(0, 2).toLowerCase() === LANG)
  try {
    return new Intl.Locale(exact ?? LANG).maximize().toString().replace(/-(Latn|Cyrl)-/, '-')
  } catch {
    return LANG === 'es' ? 'es-AR' : LANG === 'pt' ? 'pt-BR' : 'en-US'
  }
})()

const REGION = (() => {
  try {
    return new Intl.Locale(LOCALE).maximize().region ?? ''
  } catch {
    return ''
  }
})()

const EURO = 'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ')
const BY_REGION: Record<string, string> = {
  AR: 'ARS', UY: 'UYU', CL: 'CLP', CO: 'COP', MX: 'MXN', PE: 'PEN', PY: 'PYG', BO: 'BOB', CR: 'CRC', DO: 'DOP', GT: 'GTQ', HN: 'HNL', NI: 'NIO',
  BR: 'BRL', AO: 'AOA', MZ: 'MZN', US: 'USD', EC: 'USD', SV: 'USD', PA: 'USD', PR: 'USD', VE: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD',
  IN: 'INR', ZA: 'ZAR', NG: 'NGN', SG: 'SGD', PH: 'PHP', CH: 'CHF',
}
/** The currency of the phone's country (pesos in Argentina, reais in Brazil, euros in Spain…); dollars if unknown. */
export const CURRENCY = EURO.includes(REGION) ? 'EUR' : (BY_REGION[REGION] ?? 'USD')

const parts = new Intl.NumberFormat(LOCALE).formatToParts(12345.6)
/** "." and "," in Argentina; "," and "." in the US. */
export const GROUP = parts.find((p) => p.type === 'group')?.value.replace(/\s/, ' ') ?? '.'
export const DECIMAL = parts.find((p) => p.type === 'decimal')?.value ?? ','

/**
 * The text in the phone's language. Spanish is the source: the key is the Spanish text itself, and
 * {name} marks are filled from vars. English and Portuguese live in i18n.dict.ts.
 */
export function t(es: string, vars?: Record<string, string | number>) {
  const dict = LANG === 'en' ? EN : LANG === 'pt' ? PT : null
  let s = dict?.[es] ?? es
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
  return s
}

/** One form or another by count: plural(n, '{n} gasto', '{n} gastos'). */
export const plural = (n: number, one: string, many: string, vars?: Record<string, string | number>) => t(n === 1 ? one : many, { n, ...vars })
