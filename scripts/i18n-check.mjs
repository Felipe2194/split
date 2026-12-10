// Lists every Spanish text shown by the app (literals in t(…) and plural(…), and lists translated item by item)
// that has no English or Portuguese version in src/i18n.dict.ts. Exits with 1 if any is missing.
import fs from 'node:fs'
import { EN, PT } from '../src/i18n.dict.ts'

const files = ['App.tsx', 'SplitSheet.tsx', 'AddFriend.tsx', 'Welcome.tsx', 'data.ts', 'share.ts', 'Avatar.tsx'].map((f) => `src/${f}`)
const keys = new Set()

for (const file of files) {
  const s = fs.readFileSync(file, 'utf8')
  for (const m of s.matchAll(/\b(t|plural)\(/g)) {
    // Walk the call's arguments; keep string literals that are not inside the {vars} object.
    let depth = 1, braces = 0, i = m.index + m[0].length
    while (i < s.length && depth) {
      const c = s[i]
      if (c === "'") {
        const end = s.indexOf("'", i + 1)
        if (!braces && /[a-záéíóúñ]/i.test(s.slice(i + 1, end))) keys.add(s.slice(i + 1, end))
        i = end + 1
        continue
      }
      if (c === '(') depth++
      else if (c === ')') depth--
      else if (c === '{') braces++
      else if (c === '}') braces--
      i++
    }
  }
  // Arrays whose items go through t() one by one.
  for (const arr of s.matchAll(/\[((?:\s*'[^']*',?\s*)+)\]/g)) {
    const around = s.slice(arr.index, arr.index + arr[0].length + 40)
    if (/\.map\(\(n\) => t\(n\)\)/.test(around) || /Abrí la app|Volvé acá/.test(arr[0])) for (const l of arr[1].matchAll(/'([^']*)'/g)) keys.add(l[1])
  }
}
for (const l of fs.readFileSync('src/AddFriend.tsx', 'utf8').matchAll(/'(Volvé acá[^']*)'/g)) keys.add(l[1])
keys.delete('conjunction')

const missing = [...keys].flatMap((k) => [!(k in EN) && `en: ${k}`, !(k in PT) && `pt: ${k}`].filter(Boolean))
const unused = Object.keys(EN).filter((k) => !keys.has(k))
console.log(`${keys.size} textos`)
if (unused.length) console.log(`Sin usar en el diccionario:\n  ${unused.join('\n  ')}`)
if (missing.length) {
  console.log(`Faltan traducciones:\n  ${missing.join('\n  ')}`)
  process.exit(1)
}
console.log('Todo traducido.')
