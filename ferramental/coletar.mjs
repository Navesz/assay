#!/usr/bin/env node
// COLLECTS THE CVM FINANCIAL STATEMENTS AND WRITES THE DATASET.
//
// The source is dados.cvm.gov.br: a statement filed by a listed company is
// PUBLIC information by law, published under ODbL. There is no price here, and
// the absence is deliberate — every indicator that depends on a quote (P/E,
// P/B, dividend yield) needs a paid API whose date stamp, measured on
// 2026-09-07, is the cache's clock and not the time of the trade. What is left
// is the company by the numbers it declared itself.
//
//   node ferramental/coletar.mjs           collects, writes conteudo/empresas.json,
//                                          conteudo/fora.json, conteudo/recibos.json and
//                                          the counts of the README
//   node ferramental/coletar.mjs --conferir  does not write; exits 1 if a file diverges
//
// NOTHING CHANGED, NOTHING WRITTEN: `coletadoEm` is the day of the collection that
// brought the numbers that are there, and not of the last time somebody looked. The
// second one is in the runs of `.github/workflows/atualizar.yml`.
//
// This file has the network, the disk and the clock. What the rows MEAN — which
// year, which account, which scale, which code — is in `derivar.mjs`, that has
// none of the three and is tested with rows of the real filings.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { baixar, BASE } from './cvm.mjs'
import { anoCompleto, derivar, escrever, foraDaConta, lerCsv } from './derivar.mjs'
import { comContagens } from './leiame.mjs'
import { lerZip } from './zip.mjs'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const CACHE = join(RAIZ, '.cache-cvm')
const DESTINO = join(RAIZ, 'conteudo', 'empresas.json')
// A FILE OF ITS OWN, because the page only asks for it when somebody opens a receipt:
// the lines of three hundred companies are not in the way of who came to see the table.
const DOS_RECIBOS = join(RAIZ, 'conteudo', 'recibos.json')
// AND ANOTHER, because the browser loads `empresas.json` whole: with the two lists in
// one file, whoever opened the table also downloaded the 339 companies that are not in it.
const DE_FORA = join(RAIZ, 'conteudo', 'fora.json')
const LEIAME = join(RAIZ, 'README.md')

// Five years are what a growth rate needs in order to mean anything, and who has not filed
// the base year yet is shown by the one before: its five begin one year earlier.
const ANOS_ANTES = 5

/** Opens each yearly ZIP once, and remembers the years the CVM does not have. */
function arquivosDe(documento) {
  const nome = documento.toLowerCase()
  const abertos = new Map()
  const abrir = async (ano) => {
    if (!abertos.has(ano)) {
      const bytes = await baixar(
        `${BASE}/DOC/${documento}/DADOS/${nome}_cia_aberta_${ano}.zip`,
        join(CACHE, `${nome}_${ano}.zip`),
      )
      abertos.set(ano, bytes && lerZip(bytes))
    }
    return abertos.get(ano)
  }
  /** The CNPJs in the index of a year: who filed. */
  const quem = async (ano) => {
    const arquivo = await abrir(ano)
    if (!arquivo) return new Set()
    return new Set(lerCsv(arquivo.ler(`${nome}_cia_aberta_${ano}.csv`)).map((r) => r.CNPJ_CIA))
  }
  const quantos = async (ano) => (await quem(ano)).size
  /** Year → file, from `de` to `ate`, without the ones that do not exist. */
  const entre = async (de, ate) => {
    const arquivos = new Map()
    for (let ano = de; ano <= ate; ano++) {
      const arquivo = await abrir(ano)
      if (arquivo) arquivos.set(ano, arquivo)
    }
    return arquivos
  }
  return { quem, quantos, entre }
}

async function principal() {
  const conferir = process.argv.includes('--conferir')
  process.stderr.write('assay · coletando as demonstrações da CVM\n')

  const hoje = new Date()
  const anoAtual = hoje.getFullYear()
  const dfp = arquivosDe('DFP')
  const fca = arquivosDe('FCA')
  const ano = await anoCompleto(anoAtual, dfp.quantos)
  const anoDaFicha = await anoCompleto(anoAtual, fca.quantos)
  const cadastro = await baixar(
    `${BASE}/CAD/DADOS/cad_cia_aberta.csv`,
    join(CACHE, 'cad_cia_aberta.csv'),
  )
  if (!cadastro) throw new Error('a CVM não tem mais o cad_cia_aberta.csv no lugar de sempre')

  const derivado = derivar({
    dfp: await dfp.entre(ano - ANOS_ANTES, anoAtual),
    fca: await fca.entre(anoDaFicha, anoAtual),
    cadastro,
    ano,
  })
  const { empresas, recibos, foraDoConjunto, entregues } = derivado

  // Against the CVM's own index, and not against what the derivation says it read.
  const indice = new Set()
  for (let a = ano; a <= anoAtual; a++) for (const cnpj of await dfp.quem(a)) indice.add(cnpj)
  const anteriores = await dfp.quem(ano - 1)
  const falhas = foraDaConta({ indice, anteriores, cadastro }, derivado)
  if (falhas.length) {
    throw new Error(`as contas não fecham com o índice da CVM: ${falhas.join(', ')}`)
  }

  const artefato = {
    // The licence is an obligation, not decoration: the CVM's data is ODbL, and
    // the derived database this file IS has to go out under the same licence,
    // with attribution. See the note in the README.
    licenca: 'ODbL-1.0',
    fonte: 'Comissão de Valores Mobiliários — dados.cvm.gov.br',
    fonteUrl: `${BASE}/DOC/DFP/DADOS/`,
    exercicio: derivado.exercicio,
    // São Paulo's date: in UTC, a collection made at night comes out as tomorrow's.
    // `sv-SE` is the locale that writes a date as YYYY-MM-DD.
    coletadoEm: hoje.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }),
    naoContemPreco:
      'Nenhum indicador aqui depende de cotação. Ver a nota "por que não há preço" no site.',
    entregues,
    empresas,
  }
  const { licenca, fonte, fonteUrl } = artefato
  const arquivos = [
    [DESTINO, escrever(artefato)],
    [DE_FORA, escrever({ licenca, fonte, fonteUrl, foraDoConjunto })],
    [DOS_RECIBOS, escrever({ licenca, fonte, fonteUrl, recibos })],
  ]

  // The collection date changes every day and is not a divergence of CONTENT.
  const semData = (s) => s.replace(/"coletadoEm": "[^"]*"/, '"coletadoEm": ""')
  const divergiram = arquivos.filter(([destino, texto]) => {
    const atual = existsSync(destino) ? readFileSync(destino, 'utf8') : ''
    return semData(atual) !== semData(texto)
  })

  if (conferir) {
    for (const [destino] of divergiram) {
      process.stderr.write(`coletar --conferir: conteudo/${basename(destino)} divergiu da CVM.\n`)
    }
    if (divergiram.length) {
      process.stderr.write('  Regenere com: node ferramental/coletar.mjs\n')
      return 1
    }
    process.stderr.write(`coletar --conferir: em dia · ${empresas.length} companhias\n`)
    return 0
  }

  if (!divergiram.length) {
    process.stderr.write(`coletar: nada mudou na CVM · ${empresas.length} na tabela\n`)
    return 0
  }
  for (const [destino, texto] of arquivos) writeFileSync(destino, texto, 'utf8')
  const contado = comContagens(readFileSync(LEIAME, 'utf8'), { ...artefato, foraDoConjunto })
  writeFileSync(LEIAME, contado, 'utf8')
  process.stderr.write(
    `coletar: ${entregues} entregaram · ${empresas.length} na tabela · ` +
      `${foraDoConjunto.length} de fora, com o motivo · exercício ${artefato.exercicio}\n` +
      '  As imagens do README e o cartão podem ter ficado para trás:\n' +
      '  npm run build && node ferramental/vitrine.mjs\n',
  )
  return 0
}

process.exitCode = await principal()
