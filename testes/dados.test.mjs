// THE DATA THAT IS IN THE REPOSITORY, looked at without the CVM.
//
// `testes/derivar.test.mjs` proves the rules on a sample. This one looks at the
// artifact the page publishes: that no row breaks a rule the page writes down, and that
// the filers add up. The README and the pictures have files of their own.
//
// What it cannot see is whether the numbers are the CVM's. That is
// `node ferramental/coletar.mjs --conferir`, which needs the network.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const ler = (...caminho) => readFileSync(join(RAIZ, ...caminho), 'utf8')

// Whoever is out is in a file of its own, because the first one goes whole to the browser.
const dados = {
  ...JSON.parse(ler('conteudo', 'empresas.json')),
  foraDoConjunto: JSON.parse(ler('conteudo', 'fora.json')).foraDoConjunto,
}
const glossario = JSON.parse(ler('conteudo', 'indicadores.json'))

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

test('a caveat is on every company it is true of, and on no other', () => {
  let vistas = 0
  for (const { nome, lucro, receita, indicadores } of dados.empresas) {
    const { margemLiquida, margemOperacional, retornoSobrePatrimonio, alavancagem } = indicadores
    const pequeno = retornoSobrePatrimonio.valor > 0.2 && alavancagem.valor > 5
    assert.equal(retornoSobrePatrimonio.ressalva === 'patrimonio-pequeno', pequeno, nome)
    // The operating result is not in the file: it comes from the margin, when there is one.
    if (margemOperacional.valor === null || lucro === null) continue
    const alem = lucro > 0 && lucro > margemOperacional.valor * receita * (1 + 1e-9)
    if (margemLiquida.valor !== null && !margemLiquida.alerta) {
      assert.equal(margemLiquida.ressalva === 'alem-da-operacao', alem, nome)
    }
    if (retornoSobrePatrimonio.valor !== null && !pequeno) {
      assert.equal(retornoSobrePatrimonio.ressalva === 'alem-da-operacao', alem, nome)
      vistas += alem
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
