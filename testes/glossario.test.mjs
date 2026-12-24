// THE TWO LANGUAGES, against the one contract. The build of this project only ever sees a
// complete translation; what is proved here is what happens to an incomplete one.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const lerJson = (rel) => JSON.parse(readFileSync(join(RAIZ, 'conteudo', rel), 'utf8'))
const modulo = (nome) => import(pathToFileURL(join(RAIZ, 'conteudo', nome)).href)

const { conferirChaves, conferirTraducao, formaDoGlossario } = await modulo('glossario.ts')
const { esquemaSite, traduzir } = await modulo('esquema.ts')

const { empresas } = lerJson('empresas.json')
const { foraDoConjunto } = lerJson('fora.json')
const PT = lerJson('indicadores.json')
const EN = lerJson('en/indicadores.json')
const SITE = lerJson('site.json')
const SITE_EN = lerJson('en/site.json')

/** Every string of a JSON, as the list of keys that leads to it. */
const textosDe = (valor, caminho = []) =>
  typeof valor === 'string'
    ? [caminho]
    : Object.entries(valor).flatMap(([k, v]) => textosDe(v, [...caminho, k]))

function mudar(json, caminho, como) {
  const copia = structuredClone(json)
  const dono = caminho.slice(0, -1).reduce((o, k) => o[k], copia)
  como(dono, caminho.at(-1))
  return copia
}
const apagar = (dono, chave) => delete dono[chave]

const comparar = (en) => {
  const traducao = formaDoGlossario(en, 'en/indicadores')
  conferirChaves(traducao, empresas, foraDoConjunto, 'conteudo/en/indicadores.json')
  conferirTraducao(formaDoGlossario(PT, 'indicadores'), traducao, 'conteudo/en/indicadores.json')
}
const doSite = (en) => traduzir(esquemaSite(SITE, 'site'), en, 'en/site')

test('deleting any one string of the English version is an error that names it', () => {
  comparar(EN)
  doSite(SITE_EN)
  for (const [json, conferir, arquivo] of [
    [EN, comparar, 'conteudo/en/indicadores.json'],
    [SITE_EN, doSite, 'conteudo/en/site.json'],
  ]) {
    const textos = textosDe(json)
    assert.ok(textos.length > 10, arquivo)
    for (const caminho of textos) {
      assert.throws(
        () => conferir(mudar(json, caminho, apagar)),
        ({ name, message }) =>
          name === 'ErroDeConteudo' &&
          message.includes(arquivo) &&
          message.includes(String(caminho.at(-1))),
        `${arquivo}: ${caminho.join('.')} is not missed`,
      )
    }
  }
})

test('a translated list one item short is an error', () => {
  for (const caminho of [
    ['semNumero', 'motivos'],
    ['foraDoConjunto', 'motivos'],
    ['correcoes'],
    ['ressalvas', 'lista'],
    ['dadosAbertos', 'arquivos'],
    ['lista'],
    ['mercados'],
  ]) {
    assert.throws(
      () => comparar(mudar(EN, caminho, (dono, chave) => dono[chave].pop())),
      /ErroDeConteudo|chave sem texto|não acompanha/,
    )
  }
  // Each language explains the terms its own reader lacks: that one may differ.
  comparar(mudar(EN, ['termos', 'lista'], (dono, chave) => dono[chave].pop()))
})

test('a hole lost in the translation, or a unit changed, is an error', () => {
  const semFuro = (dono, chave) => (dono[chave] = 'fiscal year to')
  assert.throws(() => comparar(mudar(EN, ['avisos', 'exercicio'], semFuro)), /avisos\.exercicio/)
  // A headline that lost a number is a sentence with a hole in the middle.
  assert.throws(
    () => comparar(mudar(EN, ['leitura', 'manchete', 'titulo'], semFuro)),
    /manchete\.titulo/,
  )
  const outraUnidade = (dono, chave) => (dono[chave] = 'vezes')
  assert.throws(() => comparar(mudar(EN, ['lista', 0, 'unidade'], outraUnidade)), /unidade/)
})

test('a key of the data with no text is an error in either language', () => {
  const conferir = (glossario, companhias, fora) =>
    conferirChaves(formaDoGlossario(glossario, 'indicadores'), companhias, fora, 'x.json')
  const [primeira] = empresas
  const com = (diferente) => [{ ...primeira, ...diferente }]
  const celula = (i) => com({ indicadores: { ...primeira.indicadores, margemLiquida: i } })
  for (const glossario of [PT, EN]) {
    conferir(glossario, empresas, foraDoConjunto)
    for (const [companhias, fora, chave] of [
      [celula({ valor: null, motivo: 'motivo-novo' }), [], 'motivo-novo'],
      [celula({ valor: null }), [], '(sem motivo)'],
      [celula({ valor: 1, alerta: 'alerta-novo' }), [], 'alerta-novo'],
      [celula({ valor: 1, ressalva: 'ressalva-nova' }), [], 'ressalva-nova'],
      [celula({ valor: 1, ingenuo: 2, correcao: 'correcao-nova' }), [], 'correcao-nova'],
      [com({ receitaRiscada: { ingenuo: 2, correcao: 'outra-nova' } }), [], 'outra-nova'],
      [
        com({ receitaRiscada: { ingenuo: 2, motivo: 'motivo-da-receita' } }),
        [],
        'motivo-da-receita',
      ],
      [com({ mercado: 'Feira' }), [], 'Feira'],
      [empresas, [{ motivo: 'saiu-por-outra' }], 'saiu-por-outra'],
      [com({ indicadores: { ...primeira.indicadores, giro: { valor: 1 } } }), [], 'giro'],
    ]) {
      assert.throws(
        () => conferir(glossario, companhias, fora),
        ({ message }) => message.includes(chave),
        chave,
      )
    }
  }
  const { alavancagem, ...semAlavancagem } = primeira.indicadores
  assert.ok(alavancagem)
  assert.throws(
    () => conferir(PT, com({ indicadores: semAlavancagem }), []),
    /explicado e não calculado: alavancagem/,
  )
})
