// THE DATA THAT IS IN THE REPOSITORY, looked at without the CVM.
//
// `testes/derivar.test.mjs` proves the rules on a sample. This one looks at the
// artifact the page publishes: that no row breaks a rule the page writes down, that
// the filers add up, and that the README and its image say the same numbers.
//
// What it cannot see is whether the numbers are the CVM's. That is
// `node ferramental/coletar.mjs --conferir`, which needs the network.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const ler = (...caminho) => readFileSync(join(RAIZ, ...caminho), 'utf8')
const modulo = (nome) => import(pathToFileURL(join(RAIZ, 'ferramental', nome)).href)

// Whoever is out is in a file of its own, because the first one goes whole to the browser.
const dados = {
  ...JSON.parse(ler('conteudo', 'empresas.json')),
  foraDoConjunto: JSON.parse(ler('conteudo', 'fora.json')).foraDoConjunto,
}
const glossario = JSON.parse(ler('conteudo', 'indicadores.json'))
const { comContagens, contagens } = await modulo('leiame.mjs')

test('everybody who filed is on one side, once', () => {
  const cnpjs = [...dados.empresas, ...dados.foraDoConjunto].map((e) => e.cnpj)
  assert.equal(cnpjs.length, dados.entregues)
  assert.equal(new Set(cnpjs).size, dados.entregues)
})

test('no row has a ratio the page says does not exist', () => {
  for (const { nome, patrimonio, receita, indicadores } of dados.empresas) {
    if (patrimonio !== null && patrimonio <= 0) {
      assert.equal(indicadores.retornoSobrePatrimonio.valor, null, nome)
      assert.equal(indicadores.alavancagem.valor, null, nome)
    }
    if (receita !== null && receita <= 0) {
      assert.equal(indicadores.margemLiquida.valor, null, nome)
      assert.equal(indicadores.margemOperacional.valor, null, nome)
    }
  }
})

test('a cell has a finite number or a reason, never both and never neither', () => {
  const comTexto = new Set(glossario.semNumero.motivos.map((m) => m.chave))
  for (const { nome, indicadores } of dados.empresas) {
    for (const [chave, { valor, motivo }] of Object.entries(indicadores)) {
      if (valor === null)
        assert.ok(comTexto.has(motivo), `${nome}: ${chave} is blank for "${motivo}"`)
      else assert.ok(Number.isFinite(valor) && motivo === undefined, `${nome}: ${chave}`)
    }
  }
})

test('every mark and every exclusion has its text', () => {
  const escritos = (lista) => new Set(lista.map((m) => m.chave))
  const textos = {
    alerta: escritos(glossario.foraDaOrdem.alertas),
    ressalva: escritos(glossario.ressalvas.lista),
    correcao: escritos(glossario.correcoes),
  }
  for (const { nome, receitaRiscada = {}, indicadores } of dados.empresas) {
    for (const celula of [receitaRiscada, ...Object.values(indicadores)]) {
      for (const [marca, com] of Object.entries(textos)) {
        if (celula[marca]) assert.ok(com.has(celula[marca]), `${nome}: "${celula[marca]}"`)
      }
    }
  }
  const motivos = escritos(glossario.foraDoConjunto.motivos)
  for (const { nome, motivo } of dados.foraDoConjunto) {
    assert.ok(motivos.has(motivo), `${nome}: "${motivo}"`)
  }
})

test('a caveat is only on a company it is true of', () => {
  let vistas = 0
  for (const { nome, lucro, receita, indicadores } of dados.empresas) {
    const { margemLiquida, margemOperacional, retornoSobrePatrimonio, alavancagem } = indicadores
    if (margemLiquida.ressalva) {
      assert.ok(lucro > 0 && lucro > margemOperacional.valor * receita, nome)
      vistas++
    }
    if (retornoSobrePatrimonio.ressalva) {
      assert.ok(retornoSobrePatrimonio.valor > 0.2 && alavancagem.valor > 5, nome)
      vistas++
    }
  }
  assert.ok(vistas > 0)
})

test('the ratios are the ones of the amounts next to them', () => {
  for (const { nome, receita, lucro, patrimonio, indicadores } of dados.empresas) {
    const { margemLiquida, retornoSobrePatrimonio } = indicadores
    if (receita !== null && margemLiquida.valor !== null) {
      assert.ok(Math.abs(margemLiquida.valor - lucro / receita) < 1e-9, nome)
    }
    if (patrimonio !== null && retornoSobrePatrimonio.valor !== null) {
      assert.ok(Math.abs(retornoSobrePatrimonio.valor - lucro / patrimonio) < 1e-9, nome)
    }
  }
})

test('the README says the numbers of the data', () => {
  const leiame = ler('README.md')
  assert.equal(
    comContagens(leiame, dados),
    leiame,
    'the README is behind the data: node ferramental/coletar.mjs rewrites both',
  )
  // Every reason somebody is out for has its line. A new one would leave the table
  // of the README not adding up, with nobody told.
  for (const motivo of new Set(dados.foraDoConjunto.map((f) => f.motivo))) {
    assert.ok(leiame.includes(`<!-- n:${motivo} -->`), `the README does not count "${motivo}"`)
  }
})

test('the counter of the README rewrites the number, the badge and a reason that is gone', () => {
  const texto =
    'badge/companies-1-x img.shields.io/badge/companies-1-6fd3b8 ' +
    '<!-- n:entregues -->1<!-- /n --> <!-- n:motivo-extinto -->9<!-- /n -->'
  const { entregues, publicadas } = contagens(dados)
  assert.equal(
    comContagens(texto, dados),
    `badge/companies-1-x img.shields.io/badge/companies-${publicadas}-6fd3b8 ` +
      `<!-- n:entregues -->${entregues}<!-- /n --> <!-- n:motivo-extinto -->0<!-- /n -->`,
  )
})

test('the sample in the README is drawn from the data of today', async () => {
  const { amostraDoLeiame } = await modulo('imagens.mjs')
  assert.equal(
    ler('docs', 'assets', 'assay-sample.svg'),
    amostraDoLeiame(),
    'the sample is behind the data: node ferramental/imagens.mjs',
  )
})
