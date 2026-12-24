// THE PICTURES SAY THE NUMBERS OF TODAY. A picture cannot be read by a test, and cannot be
// taken again by one either, so each file carries the hash of what it was taken of, and here
// it is compared with what it would be taken of now.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { RAIZ, RETORNO, acervo, atrasados, figuras, lacreDe } from '../ferramental/figuras.mjs'
import { cartao, ordenar } from '../lib/tabela.ts'
import { formatosDe } from '../lib/formatos.ts'

const HOJE = figuras()
const lacres = (de) => figuras(de).map((f) => f.lacre)
/** The same repository with one company changed. */
const comOutra = (qual, mudar) => {
  const de = acervo()
  mudar(ordenar(de.empresas, RETORNO, true, 'ingenua').at(qual))
  return de
}

test('no picture is behind the data', () => {
  assert.deepEqual(
    HOJE.flatMap(atrasados),
    [],
    'npm run build && node ferramental/vitrine.mjs takes them again',
  )
})

test('the weekly refresh takes all of them along', () => {
  const fluxo = readFileSync(join(RAIZ, '.github', 'workflows', 'atualizar.yml'), 'utf8')
  const levados = /^ +git add (.+)$/m.exec(fluxo)[1].split(' ')
  for (const arquivo of HOJE.flatMap((f) => f.arquivos)) {
    assert.ok(
      levados.some((l) => arquivo === l || arquivo.startsWith(`${l}/`)),
      `${arquivo} would be taken again and left behind`,
    )
  }
})

test('another number in first place is another picture, in every one of them', () => {
  const mudado = comOutra(0, (c) => (c.indicadores[RETORNO].ingenuo *= 2))
  lacres(mudado).forEach((lacre, i) => assert.notEqual(lacre, HOJE[i].lacre, HOJE[i].arquivos[0]))
})

test('a company no picture shows does not ask for any to be taken again', () => {
  const mudado = comOutra(100, (c) => (c.nome = 'OUTRA S.A.'))
  assert.deepEqual(
    lacres(mudado),
    HOJE.map((f) => f.lacre),
  )
})

test('another word next to a number is another recording, and nothing else', () => {
  const de = acervo()
  de.glossarios.en.avisos.individual = 'of the parent alone'
  const mudaram = figuras(de).filter((f, i) => f.lacre !== HOJE[i].lacre)
  assert.deepEqual([...new Set(mudaram.map((f) => f.tipo))], ['troca'])
})

test('another word on the card is another card', () => {
  const de = acervo()
  de.glossarios.pt.leitura.cartao.lugar = 'A primeira de {n}.'
  const mudaram = figuras(de).filter((f, i) => f.lacre !== HOJE[i].lacre)
  assert.deepEqual(
    mudaram.flatMap((f) => f.arquivos),
    ['public/og.png'],
  )
})

test('with no loss in first place the card is the title, and says no number', () => {
  const de = acervo()
  de.empresas = de.empresas.filter((c) => c.patrimonio === null || c.patrimonio > 0)
  for (const idioma of ['pt', 'en']) {
    const [site, glossario] = [de.sites[idioma], de.glossarios[idioma]]
    const f = formatosDe(site.meta.idioma, glossario.grandezas)
    assert.equal(cartao(de.empresas, glossario, f), null)
    const { diz } = figuras(de).find((g) => g.arquivos[0] === `public${site.meta.og.caminho}`)
    assert.ok(diz.includes(site.home.titulo))
    assert.doesNotMatch(diz, /class="numero"/)
  }
  // The other pictures are of whoever is there, and there is always somebody.
  assert.equal(figuras(de).length, HOJE.length)
})

test('the card has the size the page declares, in both languages', () => {
  const { sites } = acervo()
  const caminhos = Object.values(sites).map(({ meta }) => meta.og.caminho)
  assert.equal(new Set(caminhos).size, 2, 'one card for two languages')
  for (const { meta } of Object.values(sites)) {
    const bytes = readFileSync(join(RAIZ, 'public', meta.og.caminho))
    assert.deepEqual(
      [bytes.readUInt32BE(16), bytes.readUInt32BE(20)],
      [meta.og.largura, meta.og.altura],
    )
    // WhatsApp shows no preview at all for a heavy one.
    assert.ok(bytes.length < 300_000)
  }
})

test('a file with no seal has none', () => {
  assert.equal(lacreDe(readFileSync(join(RAIZ, 'public', 'icone-192.png'))), null)
})
