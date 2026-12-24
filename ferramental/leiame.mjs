// THE NUMBERS OF THE README, WRITTEN BY WHOEVER COUNTED THEM.
//
// The README said 425 companies filed, 272 in the table and 13 left out, typed by
// hand in five places, and the three numbers were from the day somebody typed them.
// Now each one sits between a pair of comments that says what it is:
//
//   <!-- n:entregues -->675<!-- /n -->
//
// `coletar.mjs` rewrites them together with the data, and `testes/leiame.test.mjs`
// fails when the two disagree. The first sentence is one of them, whole: it has two
// numbers in it, and on the day it stops being true another one has to be there.
//
// NEVER AT THE START OF A LINE. There, Markdown takes the comment for a block of HTML, cuts
// the paragraph in two and leaves the rest of the line without its bold and its links.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { formatosDe } from '../lib/formatos.ts'
import { abertura, quantosRiscados } from '../lib/tabela.ts'

const CONTEUDO = join(dirname(fileURLToPath(import.meta.url)), '..', 'conteudo')
const lerIngles = (nome) => JSON.parse(readFileSync(join(CONTEUDO, 'en', nome), 'utf8'))

/** What the page in English opens with, which is what the README opens with. */
function aberturaEmIngles(empresas) {
  const [glossario, { meta, home }] = [lerIngles('indicadores.json'), lerIngles('site.json')]
  const f = formatosDe(meta.idioma, glossario.grandezas)
  const { titulo, subtitulo } = abertura(empresas, glossario, home, f)
  // The spaces of `Intl` do not break and do not show. In a file people edit they are a trap.
  return [titulo, subtitulo].map((frase) => frase.replace(/\s/g, ' '))
}

/** Every number the README can ask for, from `empresas.json` and `fora.json` together. */
export function contagens({ entregues, exercicio, empresas, foraDoConjunto }) {
  const [manchete, explicacao] = aberturaEmIngles(empresas)
  const n = {
    manchete,
    explicacao,
    exercicio,
    entregues,
    publicadas: empresas.length,
    fora: foraDoConjunto.length,
    individuais: empresas.filter((e) => e.base === 'individual').length,
    riscados: quantosRiscados(empresas),
    // Whoever is shown by the statement of the year before, on either side.
    atrasadas: [...empresas, ...foraDoConjunto].filter(
      (e) => e.exercicio.slice(0, 4) < exercicio.slice(0, 4),
    ).length,
    // In the table by the year shown, and gone since.
    'sem-negociar': empresas.filter((e) => !e.tickers.length && e.encerrados.length).length,
    'com-registro-cancelado': empresas.filter((e) => e.registroCanceladoEm).length,
    'com-crescimento': empresas.filter((e) => e.indicadores.crescimentoDeReceita.valor !== null)
      .length,
  }
  for (const { motivo } of foraDoConjunto) n[motivo] = (n[motivo] ?? 0) + 1
  return n
}

export function comContagens(texto, artefato) {
  const n = contagens(artefato)
  return texto
    .replace(/<!-- n:([\w-]+) -->[^<]*<!-- \/n -->/g, (_, qual) => {
      // A reason nobody has today is zero, and not the number of the last time.
      return `<!-- n:${qual} -->${n[qual] ?? 0}<!-- /n -->`
    })
    .replace(/(img\.shields\.io\/badge\/companies-)\d+/, `$1${n.publicadas}`)
}
