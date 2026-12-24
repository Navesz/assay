// THE FILES SOMEBODY ELSE'S PROGRAM READS. Nobody opens a CSV to see whether it is right:
// it goes straight into an average. What is held here is its shape, the reason next to each
// blank, and the dictionary that says what each column is.
//
// That the files are really in `out/data/`, with the numbers of the page, is in
// `testes/navegador.mjs`, which runs after the build.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { AMOSTRA, deUmTexto } from './amostra.mjs'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const ler = (...rel) => readFileSync(join(RAIZ, ...rel), 'utf8')
const lerJson = (rel) => JSON.parse(ler('conteudo', rel))
const modulo = (...rel) => import(pathToFileURL(join(RAIZ, ...rel)).href)

const { camposDe, emCsv, linhaDe, pacoteDe } = await modulo('lib', 'abertos.ts')
const { formaDoDicionario } = await modulo('conteudo', 'dicionario.ts')

const { empresas } = lerJson('empresas.json')
const { recibos } = lerJson('recibos.json')
const dicionario = formaDoDicionario(lerJson('dicionario.json'), 'dicionario')
const glossarios = { pt: lerJson('indicadores.json'), en: lerJson('en/indicadores.json') }
const linhas = empresas.map((c) => linhaDe(c, recibos[c.cnpj], 'ODbL-1.0; CVM'))
/** The companies named below are asked of the sample: the published ones change. */
const DA_AMOSTRA = deUmTexto(AMOSTRA)
const linhaDa = (nome) => {
  const c = DA_AMOSTRA.empresas.find((e) => e.nome.startsWith(nome))
  return linhaDe(c, DA_AMOSTRA.recibos[c.cnpj], 'ODbL-1.0; CVM')
}
const campos = camposDe(dicionario, glossarios)
const ONDE = { pagina: 'https://x', fonteUrl: 'https://y', versao: '2026-12-24' }

const RAZOES = Object.keys(linhas[0])
  .filter((nome) => nome.endsWith('_motivo'))
  .map((nome) => nome.replace(/_motivo$/, ''))

/** A reader of CSV as strict as the format: what comes back has to be what went in. */
function desfazer(texto) {
  const registros = [[]]
  for (const [, comAspas, simples, fim] of texto.matchAll(
    /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n)/g,
  )) {
    registros.at(-1).push(comAspas?.replaceAll('""', '"') ?? simples)
    if (fim === '\r\n') registros.push([])
  }
  assert.deepEqual(registros.pop(), [], 'the file ends at the end of a row')
  return registros
}

test('one row for each company of the table, in its order', () => {
  assert.deepEqual(
    linhas.map((l) => l.cnpj),
    empresas.map((e) => e.cnpj),
  )
})

test('a blank is never alone, and a number never has the reason of a blank', () => {
  assert.equal(RAZOES.length, 6)
  for (const linha of linhas) {
    for (const razao of RAZOES) {
      const [valor, motivo] = [linha[razao], linha[`${razao}_motivo`]]
      assert.equal(valor === null, motivo !== null, `${linha.nome}, ${razao}`)
    }
  }
})

test('the number that was struck out is not in the columns somebody is going to average', () => {
  const braskem = linhaDa('BRASKEM')
  assert.equal(braskem.retorno_sobre_patrimonio, null)
  assert.equal(braskem.retorno_sobre_patrimonio_motivo, 'patrimonio-negativo')
  assert.ok(!Object.keys(braskem).some((nome) => nome.includes('ingenuo')))
  for (const { patrimonio, retorno_sobre_patrimonio: retorno } of linhas) {
    if (patrimonio !== null && patrimonio <= 0) assert.equal(retorno, null)
  }
})

test('each kind of note is on the row of who has it', () => {
  assert.equal(linhaDa('NEXPE').margem_liquida_nota, 'maior-que-a-receita')
  assert.equal(linhaDa('CIA GAS').retorno_sobre_patrimonio_nota, 'patrimonio-pequeno')
  assert.equal(linhaDa('PADTEC').crescimento_de_receita_nota, 'escala')
  assert.equal(linhaDa('PADTEC').escala, 'corrigida')
  assert.equal(linhaDa('PETROLEO').margem_liquida_nota, null)
})

test('a row with no code in force says why', () => {
  const de = (nome) => {
    const { codigos, codigo_declarado, codigos_encerrados, encerrados_em } = linhaDa(nome)
    return [codigos, codigo_declarado, codigos_encerrados, encerrados_em]
  }
  assert.deepEqual(de('BRF'), ['', null, 'BRFS3', '2025-09-22'])
  assert.deepEqual(de('CIA SIDERURGICA'), ['', '4030', null, null])
  assert.deepEqual(de('JBS'), ['', null, null, null]) // the field was left blank
  assert.deepEqual(de('CIA PARANAENSE'), ['CPLE3', null, 'CPLE5 CPLE6', '2025-12-19 2025-11-10'])
  assert.equal(linhaDa('BRISANET').mercado_declarado, 'Balcão Não-Organizado')
  assert.equal(linhaDa('T4F').registro_cancelado_em, '2026-09-01')
  // Every notice of a row of the page is in some column of the file.
  for (const l of linhas) {
    const { codigos, codigo_declarado, codigos_encerrados } = l
    const { codigoDeclarado } = empresas.find((e) => e.cnpj === l.cnpj)
    assert.ok(codigos || codigo_declarado || codigos_encerrados || codigoDeclarado === '', l.nome)
  }
})

test('the row cites the filing the numbers came in, and carries the licence', () => {
  const petrobras = linhaDa('PETROLEO')
  const { documento, versao, recebidaEm } = DA_AMOSTRA.recibos[petrobras.cnpj].entregas.at(-1)
  assert.deepEqual(
    [petrobras.documento, petrobras.versao, petrobras.recebido_em],
    [documento, versao, recebidaEm],
  )
  assert.match(petrobras.link, new RegExp(`^https://.*NumeroSequencialDocumento=${documento}$`))
  for (const linha of linhas) assert.match(linha.licenca, /^ODbL-1\.0; /)
})

test('what is written in the CSV is what is read from it', () => {
  const [colunas, ...registros] = desfazer(emCsv(linhas))
  assert.deepEqual(colunas, Object.keys(linhas[0]))
  for (const nome of colunas) assert.match(nome, /^[a-z][a-z_]*$/, 'a name that SQL would quote')
  registros.forEach((campos, n) => {
    assert.deepEqual(
      campos,
      Object.values(linhas[n]).map((v) => (v === null ? '' : String(v))),
    )
    // The number comes back as the same number, to the last bit.
    const i = colunas.indexOf('retorno_sobre_patrimonio')
    if (campos[i]) assert.equal(Number(campos[i]), linhas[n].retorno_sobre_patrimonio)
  })
  // The exchange itself has commas in its name, and a name can have quotes.
  assert.ok(emCsv(linhas).includes('"B3 S.A. - BRASIL, BOLSA, BALCÃO"'))
  assert.deepEqual(desfazer(emCsv([{ a: 'x "y", z\r\nw', b: null, c: -0.5 }])), [
    ['a', 'b', 'c'],
    ['x "y", z\r\nw', '', '-0.5'],
  ])
})

test('the dictionary has every column, in the order of the file, with its type', () => {
  const { resources, licenses } = pacoteDe(dicionario, campos, linhas, ONDE)
  assert.equal(licenses[0].name, 'ODbL-1.0')
  const [{ path, schema }] = resources
  assert.equal(path, 'empresas.csv')
  assert.deepEqual(
    schema.fields.map((c) => c.name),
    Object.keys(linhas[0]),
  )
  const aceita = {
    string: (v) => typeof v === 'string',
    number: (v) => Number.isFinite(v),
    integer: (v) => Number.isSafeInteger(v),
    date: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v),
  }
  for (const { name, type, description, descricao } of schema.fields) {
    assert.ok(description && descricao && !/[{}]/.test(description + descricao), name)
    for (const linha of linhas) {
      const valor = linha[name]
      assert.ok(valor === null || aceita[type](valor), `${name}: ${valor} is not ${type}`)
    }
  }
})

test('a column with no text, or a text with no column, stops the build', () => {
  const semUma = campos.filter((c) => c.nome !== 'licenca')
  assert.throws(() => pacoteDe(dicionario, semUma, linhas, ONDE), /sem texto, licenca/)
  const aMais = [...campos, { nome: 'preco', tipo: 'number', en: 'x', pt: 'x' }]
  assert.throws(() => pacoteDe(dicionario, aMais, linhas, ONDE), /sem coluna, preco/)
})

test('the README only names columns that exist', () => {
  const leiame = ler('README.md')
  const secao = leiame.split('## Take the data')[1]?.split('\n## ')[0]
  assert.ok(secao, 'the README lost the section about the data')
  // The rows of its table. Around it the text also names a field of the JSON.
  const tabela = secao.split('\n').filter((l) => l.startsWith('| `'))
  const citadas = [...tabela.join('\n').matchAll(/`([a-z]+(?:_[a-z]+)*)`/g)].map(([, n]) => n)
  assert.ok(citadas.length > 10)
  const colunas = Object.keys(linhas[0])
  for (const nome of citadas) assert.ok(colunas.includes(nome), `the README cites \`${nome}\``)
})
