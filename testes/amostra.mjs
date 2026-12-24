// THE SAMPLE OF THE CVM'S FILES, for the tests that need a company with known digits. What is
// in `conteudo/` changes on the week the company files again; this does not.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { derivar } from '../ferramental/derivar.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
export const AMOSTRA = readFileSync(join(AQUI, 'cvm-amostra.txt'), 'utf8')

/** The sample as the CVM serves it: a set of latin-1 files, one per section. */
export function arquivos(texto) {
  const secoes = new Map()
  for (const secao of texto.split(/^## /m).slice(1)) {
    const [nome, ...linhas] = secao.trimEnd().split('\n')
    secoes.set(nome, linhas.join('\r\n'))
  }
  return {
    // A section the sample does not have is a file with only the header.
    ler: (nome) => Buffer.from(secoes.get(nome) ?? 'CNPJ_CIA;CD_CONTA', 'latin1'),
  }
}

export const ANOS = [2020, 2021, 2022, 2023, 2024, 2025, 2026]
/** The dataset of a sample, by the filings up to one base year. */
export const deUmTexto = (texto, ano = 2025) => {
  const zip = arquivos(texto)
  return derivar({
    dfp: new Map(ANOS.map((ano) => [ano, zip])),
    fca: new Map([[2026, zip]]),
    cadastro: zip.ler('cad_cia_aberta.csv'),
    ano,
  })
}

/** The sample with one passage changed, in every place where it appears. */
export function comTroca(...trocas) {
  let texto = AMOSTRA
  for (const [de, para] of trocas) {
    assert.ok(texto.includes(de), `the sample no longer has: ${de}`)
    texto = texto.replaceAll(de, para)
  }
  return texto
}
