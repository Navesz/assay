#!/usr/bin/env node
// WHAT A COLLECTION CHANGED, for a person to read before accepting it.
//
// The diff of `empresas.json` shows that a line went from 110605000000 to 109800000000. It
// does not show that the company refiled its statement, nor that another one left the table
// because its shares left the exchange. Whoever is going to press the button has to know
// that, with the old value and the new one side by side.
//
//   node ferramental/diferenca.mjs                   the files on disk against HEAD
//   node ferramental/diferenca.mjs --contra <ref>    against another commit
//   node ferramental/diferenca.mjs --corpo <arquivo> also writes the text of the pull request
//
// On the standard output, in the format of a GitHub Actions output: `mudou`, `titulo` and
// `ramo`. The date of the collection is not a change: it is different every day.

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { formatosDe } from '../lib/formatos.ts'
import { manchete } from '../lib/tabela.ts'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const ARQUIVOS = { empresas: 'empresas.json', fora: 'fora.json', recibos: 'recibos.json' }

const textos = JSON.parse(readFileSync(join(RAIZ, 'conteudo', 'indicadores.json'), 'utf8'))
const f = formatosDe('pt-BR', textos.grandezas)

// ── what is different ─────────────────────────────────────────────────────

const QUANTIAS = {
  receita: 'receita',
  lucro: 'lucro',
  patrimonio: 'patrimônio',
  ativoTotal: 'ativo total',
}
const CADASTRO = {
  base: 'demonstração',
  escala: 'escala',
  tickers: 'códigos',
  codigoDeclarado: 'código declarado',
  encerrados: 'códigos encerrados',
  fimIgnorado: 'fim de negociação ignorado',
  mercado: 'mercado',
  registroCanceladoEm: 'registro cancelado em',
}

/** The key, and what has a section or a table of its own. */
const CONTADOS_A_PARTE = ['cnpj', 'nome', 'exercicio', 'indicadores']

const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const porCnpj = (lista) => new Map(lista.map((e) => [e.cnpj, e]))
const ultimaEntrega = ({ recibos }, cnpj) => recibos[cnpj]?.entregas.at(-1)

/** The first way of writing the two that does not make them look the same. */
function escreverPar(de, para, maneiras) {
  const pares = maneiras.map((escrever) => [escrever(de), escrever(para)])
  return pares.find(([a, b]) => a !== b) ?? pares.at(-1)
}

/** A cell the way the page shows it, with what is next to the number. */
const celula = (i, escrever) => {
  const valor =
    i.valor === null
      ? textos.semNumero.motivos.find((m) => m.chave === i.motivo).curto
      : escrever(i.valor)
  const marcas = [i.alerta, i.ressalva, i.correcao].filter(Boolean)
  return marcas.length ? `${valor} (${marcas.join(', ')})` : valor
}
const emMil = (v) => (v === null ? 'em branco' : `R$ ${f.entregue(v / 1000)} mil`)
const doCadastro = (v) => {
  if (v === null || v === '' || v?.length === 0) return 'nenhum'
  if (!Array.isArray(v)) return String(v)
  return v.map((x) => (typeof x === 'string' ? x : `${x.codigo} em ${f.data(x.em)}`)).join(', ')
}

/** The fields of one company that are not what they were, each written before and after. */
function camposMudados(a, d) {
  const campos = []
  for (const [chave, nome] of Object.entries(QUANTIAS)) {
    if (!igual(a[chave], d[chave])) campos.push([nome, emMil(a[chave]), emMil(d[chave])])
  }
  for (const { chave, nome, unidade } of textos.lista) {
    const [de, para] = [a.indicadores[chave], d.indicadores[chave]]
    if (igual(de, para)) continue
    const exato = unidade === 'porcento' ? (v) => `${f.entregue(v * 100)}%` : f.vezes
    const maneiras = [(v) => f.indicador(v, unidade), exato, String]
    campos.push([
      nome.toLowerCase(),
      ...escreverPar(
        de,
        para,
        maneiras.map((escrever) => (i) => celula(i, escrever)),
      ),
    ])
  }
  for (const [chave, nome] of Object.entries(CADASTRO)) {
    if (!igual(a[chave], d[chave])) campos.push([nome, doCadastro(a[chave]), doCadastro(d[chave])])
  }
  // Whatever has no sentence above is told as it is in the file. A field somebody adds to
  // the collector one day must not be a change nobody hears about.
  const ditos = new Set([...Object.keys(QUANTIAS), ...Object.keys(CADASTRO), ...CONTADOS_A_PARTE])
  for (const chave of new Set([...Object.keys(a), ...Object.keys(d)])) {
    if (ditos.has(chave) || igual(a[chave], d[chave])) continue
    campos.push([chave, ...[a, d].map((e) => JSON.stringify(e[chave]) ?? 'nenhum')])
  }
  return campos
}

/**
 * The two collections, each `{ empresas, foraDoConjunto, recibos }`, and what happened
 * between them. By CNPJ, which stays the same when the name changes.
 *
 * A NEW FISCAL YEAR IS NOT A RESTATEMENT. In March every company has other numbers because
 * it is another year, and among hundreds of those the one that changed the number of the
 * SAME year is what somebody has to look at.
 */
export function diferenca(antes, depois) {
  const [a, d] = [porCnpj(antes.empresas), porCnpj(depois.empresas)]
  const [foraAntes, foraDepois] = [porCnpj(antes.foraDoConjunto), porCnpj(depois.foraDoConjunto)]
  const mudou = {
    entraram: [],
    sairam: [],
    renomeadas: [],
    refeitas: [],
    exercicioNovo: [],
    reentregues: [],
    deFora: [],
    cadastroDeFora: [],
  }
  for (const [cnpj, empresa] of d) {
    const anterior = a.get(cnpj)
    if (!anterior) {
      mudou.entraram.push({ empresa, estava: foraAntes.get(cnpj)?.motivo ?? null })
      continue
    }
    if (anterior.nome !== empresa.nome) {
      mudou.renomeadas.push({ empresa, de: anterior.nome, para: empresa.nome })
    }
    const campos = camposMudados(anterior, empresa)
    if (anterior.exercicio !== empresa.exercicio) {
      mudou.exercicioNovo.push({ empresa, anterior })
    } else if (campos.length) {
      // Whether the company filed again, or it was the collector that learned something.
      const [de, para] = [antes, depois].map((c) => ultimaEntrega(c, cnpj)?.documento ?? null)
      if (de !== para) campos.push(['documento', String(de), String(para)])
      mudou.refeitas.push({ empresa, campos })
    } else if (!igual(antes.recibos[cnpj], depois.recibos[cnpj])) {
      mudou.reentregues.push({
        empresa,
        de: ultimaEntrega(antes, cnpj),
        para: ultimaEntrega(depois, cnpj),
      })
    }
  }
  for (const [cnpj, empresa] of a) {
    if (!d.has(cnpj)) mudou.sairam.push({ empresa, motivo: foraDepois.get(cnpj)?.motivo ?? null })
  }
  for (const [cnpj, empresa] of foraDepois) {
    if (a.has(cnpj)) continue // it left the table, and is told there
    const anterior = foraAntes.get(cnpj)
    const [de, para] = [anterior?.motivo ?? null, empresa.motivo]
    if (de !== para) mudou.deFora.push({ empresa, de, para })
    // The same reason, and another year, name or date. It changes nothing on the table, and
    // it is a change in the file: a week that wrote it and proposed nothing would write it
    // again the next one, with nobody ever told.
    else if (!igual(anterior, empresa)) mudou.cadastroDeFora.push({ empresa, anterior })
  }
  for (const [cnpj, empresa] of foraAntes) {
    if (!foraDepois.has(cnpj) && !d.has(cnpj)) {
      mudou.deFora.push({ empresa, de: empresa.motivo, para: null })
    }
  }
  return mudou
}

export const nadaMudou = (mudou) => Object.values(mudou).every((lista) => lista.length === 0)

// ── and how it is told ────────────────────────────────────────────────────

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

export function tituloDe(mudou) {
  const partes = [
    [mudou.exercicioNovo, 'com exercício novo', 'com exercício novo'],
    [mudou.refeitas, 'com número diferente', 'com números diferentes'],
    [mudou.entraram, 'entrou', 'entraram'],
    [mudou.sairam, 'saiu', 'saíram'],
    [mudou.renomeadas, 'mudou de nome', 'mudaram de nome'],
    [mudou.reentregues, 'com documento novo', 'com documento novo'],
    [
      [...mudou.deFora, ...mudou.cadastroDeFora],
      'mudança entre as de fora',
      'mudanças entre as de fora',
    ],
  ]
  return `dados da CVM: ${partes
    .filter(([lista]) => lista.length)
    .map(([lista, um, varios]) => plural(lista.length, um, varios))
    .join(', ')}`
}

/**
 * A name comes from a form somebody filled in at the CVM, and this text is rendered by
 * GitHub: an `@` would notify a stranger, and a `|` would break the table.
 */
const cru = (texto) => String(texto).replace(/[&<>|@#`*_~[\]\\]/g, (c) => `&#${c.codePointAt(0)};`)

const quem = ({ nome, tickers = [] }) =>
  `**${cru(nome)}**${tickers.length ? ` ${cru(tickers.join(' '))}` : ''}`
const porque = (motivo) =>
  motivo === null
    ? 'sem entrega'
    : textos.foraDoConjunto.motivos.find((m) => m.chave === motivo).titulo.toLowerCase()

/** GitHub refuses the text of a pull request above 65,536 characters. */
const TETO = 60_000

/**
 * The text of the pull request. `teto` cuts it section by section, saying how many lines
 * are missing: in the month of the annual statements three hundred companies change at
 * once, and a text that is refused for its size is a pull request that never opens.
 */
export function corpoDe(mudou, { antes, depois }, teto = TETO) {
  const tabela = (cabeca, linhas) => ({
    cabeca: [`| ${cabeca.join(' | ')} |`, `|${cabeca.map(() => '---').join('|')}|`],
    linhas: linhas.map((l) => `| ${l.join(' | ')} |`),
  })
  const lista = (linhas) => ({ cabeca: [], linhas: linhas.map((l) => `- ${l}`) })
  const secoes = [
    [
      'Números que mudaram no mesmo exercício',
      mudou.refeitas.length,
      tabela(
        ['companhia', 'campo', 'antes', 'agora'],
        mudou.refeitas.flatMap(({ empresa, campos }) =>
          campos.map(([campo, de, para]) => [quem(empresa), campo, cru(de), cru(para)]),
        ),
      ),
    ],
    [
      'Entraram na tabela',
      mudou.entraram.length,
      lista(
        mudou.entraram.map(
          ({ empresa, estava }) =>
            `${quem(empresa)}, exercício até ${f.data(empresa.exercicio)}. ` +
            `Antes: ${estava ? `de fora, ${porque(estava)}` : 'sem entrega'}.`,
        ),
      ),
    ],
    [
      'Saíram da tabela',
      mudou.sairam.length,
      lista(
        mudou.sairam.map(({ empresa, motivo }) => `${quem(empresa)}. Agora: ${porque(motivo)}.`),
      ),
    ],
    [
      'Mudaram de nome',
      mudou.renomeadas.length,
      lista(mudou.renomeadas.map(({ de, para }) => `**${cru(de)}** → **${cru(para)}**`)),
    ],
    [
      'Exercício novo',
      mudou.exercicioNovo.length,
      tabela(
        ['companhia', 'exercício', 'receita', 'lucro'],
        mudou.exercicioNovo.map(({ empresa, anterior }) => [
          quem(empresa),
          `${f.data(anterior.exercicio)} → ${f.data(empresa.exercicio)}`,
          `${emMil(anterior.receita)} → ${emMil(empresa.receita)}`,
          `${emMil(anterior.lucro)} → ${emMil(empresa.lucro)}`,
        ]),
      ),
    ],
    [
      'Os mesmos números, em outro documento',
      mudou.reentregues.length,
      lista(
        mudou.reentregues.map(({ empresa, de, para }) =>
          de.documento === para.documento
            ? `${quem(empresa)}: mudou a entrega de um exercício anterior.`
            : `${quem(empresa)}: documento ${de.documento} (versão ${de.versao}) → ` +
              `${para.documento} (versão ${para.versao}), recebido em ${f.data(para.recebidaEm)}.`,
        ),
      ),
    ],
    [
      'Entre as que ficam de fora',
      mudou.deFora.length,
      lista(
        mudou.deFora.map(
          ({ empresa, de, para }) => `${quem(empresa)}: ${porque(de)} → ${porque(para)}.`,
        ),
      ),
    ],
    [
      'De fora pelo mesmo motivo, com outro dado',
      mudou.cadastroDeFora.length,
      lista(
        mudou.cadastroDeFora.map(({ empresa, anterior }) => {
          const campos = Object.keys(empresa).filter((k) => !igual(anterior[k], empresa[k]))
          const troca = campos.map((k) => `${k} ${cru(anterior[k])} → ${cru(empresa[k])}`)
          return `${quem(empresa)}: ${troca.join(', ')}.`
        }),
      ),
    ],
  ].filter(([, n]) => n > 0)

  const campeas = [antes, depois].map(({ empresas }) => manchete(empresas)?.campea ?? null)
  const daManchete =
    campeas[0]?.cnpj === campeas[1]?.cnpj
      ? []
      : [
          campeas[1]
            ? `**A manchete da página muda:** a primeira da leitura ingênua passa a ser ${quem(campeas[1])}.`
            : '**A manchete da página sai:** a primeira da leitura ingênua não teve prejuízo com ' +
              'patrimônio negativo, e a página volta ao título de `conteudo/site.json`.',
          '',
        ]
  const partes = [
    `Coleta de ${f.data(depois.coletadoEm)}, contra a de ${f.data(antes.coletadoEm)}. ` +
      `${plural(depois.empresas.length, 'companhia', 'companhias')} na tabela, ` +
      `${depois.foraDoConjunto.length} de fora.`,
    '',
    ...daManchete,
  ]
  let usado = partes.join('\n').length
  for (const [titulo, n, { cabeca, linhas }] of secoes) {
    const abertura = [`## ${titulo} (${n})`, '', ...cabeca]
    usado += abertura.join('\n').length + 120 // the two blank lines, and the line of the cut
    const cabem = []
    for (const linha of linhas) {
      if (usado + linha.length + 1 > teto) break
      usado += linha.length + 1
      cabem.push(linha)
    }
    partes.push(...abertura, ...cabem)
    const faltam = linhas.length - cabem.length
    if (faltam) partes.push('', `E mais ${plural(faltam, 'linha', 'linhas')}, que estão no diff.`)
    partes.push('')
  }
  return `${partes.join('\n').trimEnd()}\n`
}

// ── the command ───────────────────────────────────────────────────────────

/** The three files of a collection, read by `ler(nome)`. */
export function coletaDe(ler) {
  const { empresas, fora, recibos } = Object.fromEntries(
    Object.entries(ARQUIVOS).map(([qual, nome]) => [qual, JSON.parse(ler(nome))]),
  )
  return {
    coletadoEm: empresas.coletadoEm,
    empresas: empresas.empresas,
    foraDoConjunto: fora.foraDoConjunto,
    recibos: recibos.recibos,
  }
}

function principal(argumentos) {
  const opcao = (nome) => {
    const i = argumentos.indexOf(nome)
    return i < 0 ? null : argumentos[i + 1]
  }
  const ref = opcao('--contra') ?? 'HEAD'
  const antes = coletaDe((nome) =>
    execFileSync('git', ['show', `${ref}:conteudo/${nome}`], {
      cwd: RAIZ,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }),
  )
  const depois = coletaDe((nome) => readFileSync(join(RAIZ, 'conteudo', nome), 'utf8'))
  const mudou = diferenca(antes, depois)
  const parado = nadaMudou(mudou)
  const corpo = opcao('--corpo')
  if (corpo) {
    writeFileSync(
      corpo,
      parado
        ? `Nada mudou na CVM. A tabela é a de ${f.data(antes.coletadoEm)}.\n`
        : corpoDe(mudou, { antes, depois }),
      'utf8',
    )
  }
  process.stdout.write(
    parado
      ? 'mudou=false\n'
      : `mudou=true\ntitulo=${tituloDe(mudou)}\nramo=dados/cvm-${depois.coletadoEm}\n`,
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) principal(process.argv.slice(2))
