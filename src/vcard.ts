/** A person from the phone's address book. */
export type Contact = { name: string; phone?: string }

/** Bytes written as =XX (old Android exports) back into UTF-8 text. */
function decodeQuotedPrintable(v: string) {
  const bytes: number[] = []
  for (let i = 0; i < v.length; i++) {
    if (v[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(v.slice(i + 1, i + 3))) {
      bytes.push(parseInt(v.slice(i + 1, i + 3), 16))
      i += 2
    } else bytes.push(v.charCodeAt(i))
  }
  return new TextDecoder().decode(new Uint8Array(bytes))
}

const unescape = (v: string) => v.replace(/\\n/gi, ' ').replace(/\\([,;:\\])/g, '$1').trim()

/** Every contact in a .vcf export (iPhone Contacts or Android), sorted by name, one per name and phone. */
export function parseVCards(text: string): Contact[] {
  // Unfold: a line starting with a space or tab continues the previous one; a quoted-printable line ending in = too.
  const lines = text
    .replace(/\r\n?/g, '\n')
    .replace(/=\n/g, '')
    .replace(/\n[ \t]/g, '')
    .split('\n')
  const out: Contact[] = []
  let cur: { fn?: string; n?: string; org?: string; tel?: string } | null = null
  for (const line of lines) {
    const colon = line.indexOf(':')
    if (colon < 0) continue
    const head = line.slice(0, colon)
    const params = head.split(';')
    const key = params[0].replace(/^item\d+\./i, '').toUpperCase()
    let value = line.slice(colon + 1)
    if (params.some((p) => /ENCODING=QUOTED-PRINTABLE/i.test(p))) value = decodeQuotedPrintable(value)
    if (key === 'BEGIN' && /VCARD/i.test(value)) cur = {}
    else if (!cur) continue
    else if (key === 'FN') cur.fn = unescape(value)
    else if (key === 'N') {
      const [last = '', first = '', middle = ''] = value.split(';').map(unescape)
      cur.n = [first, middle, last].filter(Boolean).join(' ')
    } else if (key === 'ORG') cur.org = unescape(value.split(';')[0])
    else if (key === 'TEL' && (!cur.tel || params.some((p) => /CELL|MOBILE|PREF/i.test(p)))) cur.tel = value.replace(/[^\d+]/g, '') || undefined
    else if (key === 'END' && /VCARD/i.test(value)) {
      const name = (cur.fn || cur.n || cur.org || '').replace(/\s+/g, ' ').trim()
      if (name) out.push({ name, phone: cur.tel })
      cur = null
    }
  }
  const seen = new Set<string>()
  return out
    .filter((c) => {
      const k = `${c.name.toLowerCase()}|${c.phone ?? ''}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }))
}

/** Lowercase without accents, for searching "lucia" and finding Lucía. */
export const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Matches every word typed against the name (any order), or digits against the phone. */
export function matches(c: Contact, query: string) {
  const q = fold(query.trim())
  if (!q) return true
  const name = fold(c.name)
  if (q.split(/\s+/).every((w) => name.includes(w))) return true
  const digits = query.replace(/\D/g, '')
  return digits.length >= 3 && !!c.phone?.replace(/\D/g, '').includes(digits)
}
