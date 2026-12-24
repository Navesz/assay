// THE COUNTS OF THE README, WRITTEN BY WHOEVER COUNTED THEM.
//
// The README said 425 companies filed, 272 in the table and 13 left out, typed by
// hand in five places, and the three numbers were from the day somebody typed them.
// Now each one sits between a pair of comments that says what it is:
//
//   <!-- n:entregues -->675<!-- /n -->
//
// `coletar.mjs` rewrites them together with the data, and `testes/dados.test.mjs`
// fails when the two disagree.

import { quantosRiscados } from '../lib/tabela.ts'

/** Every number the README can ask for, from `empresas.json` and `fora.json` together. */
export function contagens({ entregues, exercicio, empresas, foraDoConjunto }) {
  const n = {
    exercicio,
    entregues,
    publicadas: empresas.length,
    fora: foraDoConjunto.length,
    individuais: empresas.filter((e) => e.base === 'individual').length,
    riscados: quantosRiscados(empresas),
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
