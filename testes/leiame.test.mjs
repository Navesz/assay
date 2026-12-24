// THE README, HELD TO THE DATA. It is the one page of this project nobody builds, and the
// first one people read: what it says of a number, of a company or of a picture is checked
// here, or it is true only on the day it was written.

import { strict as assert } from 'node:assert'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { comContagens, contagens } from '../ferramental/leiame.mjs'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const ler = (...caminho) => readFileSync(join(RAIZ, ...caminho), 'utf8')
const lerJson = (...caminho) => JSON.parse(ler('conteudo', ...caminho))

const LEIAME = ler('README.md')
const dados = {
  ...lerJson('empresas.json'),
  foraDoConjunto: lerJson('fora.json').foraDoConjunto,
}

test('the README says the numbers of the data', () => {
  assert.equal(
    comContagens(LEIAME, dados),
    LEIAME,
    'the README is behind the data: node ferramental/coletar.mjs rewrites both',
  )
  // Every reason somebody is out for has its line. A new one would leave the table
  // of the README not adding up, with nobody told.
  for (const motivo of new Set(dados.foraDoConjunto.map((f) => f.motivo))) {
    assert.ok(LEIAME.includes(`<!-- n:${motivo} -->`), `the README does not count "${motivo}"`)
  }
})

test('the counter rewrites the number, the badge and a reason that is gone', () => {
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

test('it opens with what the data says, and with the plain title when it stops saying it', () => {
  const { manchete, explicacao } = contagens(dados)
  // The first paragraph of the file, right under the name.
  assert.equal(
    LEIAME.split('\n')[2],
    `**<!-- n:manchete -->${manchete}<!-- /n -->** <!-- n:explicacao -->${explicacao}<!-- /n -->`,
  )
  assert.match(manchete, new RegExp(`\\b${dados.empresas.length} companies\\b`))
  // Nobody with negative equity: the winner did not lose money, and nobody may say it did.
  const semAchado = {
    ...dados,
    empresas: dados.empresas.filter((e) => e.patrimonio === null || e.patrimonio > 0),
  }
  const { titulo, subtitulo } = lerJson('en', 'site.json').home
  const sem = contagens(semAchado)
  assert.deepEqual([sem.manchete, sem.explicacao], [titulo, subtitulo])
})

test('no line starts with a comment, which would cut the paragraph in two', () => {
  const linhas = LEIAME.split('\n').filter((linha) => /^ {0,3}<!--/.test(linha))
  assert.deepEqual(linhas, [])
})

test('the companies it names are still what it says of them', () => {
  const de = (codigo) => dados.empresas.find((e) => e.tickers.includes(codigo))
  const noBalcao = dados.foraDoConjunto
    .filter((e) => e.motivo === 'so-no-balcao')
    .flatMap((e) => e.codigos)
  const citada = (nome) => assert.ok(LEIAME.includes(nome), `the README no longer names ${nome}`)
  for (const [nome, vale] of [
    ['TIM files it full of zeros', de('TIMS3')?.base === 'individual'],
    ['Assaí files none', de('ASAI3')?.base === 'individual'],
    ['Padtec went', de('PDTC3')?.escala === 'corrigida'],
    ['Raízen closes in March', de('RAIZ4')?.exercicio.slice(5) === '03-31'],
    ['CSN typed `4030`', dados.empresas.some((e) => e.codigoDeclarado === '4030')],
    ['return on equity of Petrobras', /PETROBRAS/.test(de('PETR4')?.nome)],
    ['MRS and Rumo Malha Norte', ['MRSA3', 'FRRN3B'].every((c) => noBalcao.includes(c))],
  ]) {
    citada(nome)
    assert.ok(vale, `"${nome}" is in the README and not in the data`)
  }
})

test('it counts the ratios there are', () => {
  const { lista } = lerJson('en', 'indicadores.json')
  assert.equal(lista.length, 6, 'the README says six')
  assert.match(LEIAME, /\bsix ratios\b/)
  assert.match(LEIAME, /\bseis indicadores\b/)
  for (const { nome } of lista) {
    assert.ok(LEIAME.includes(`| ${nome.toLowerCase()} |`), `the README has no line for ${nome}`)
  }
})

test('every file it points to is there', () => {
  const caminhos = [
    ...[...LEIAME.matchAll(/(?:src|srcset)="([^"]+)"/g)].map((m) => m[1]),
    ...[...LEIAME.matchAll(/\]\(([^)#]+)\)/g)].map((m) => m[1]),
  ].filter((c) => !c.startsWith('https:'))
  assert.ok(caminhos.length >= 6)
  for (const caminho of caminhos) assert.ok(existsSync(join(RAIZ, caminho)), caminho)
  // And every link inside the page has a heading to go to, spelled the way GitHub does.
  const titulos = [...LEIAME.matchAll(/^#{2,3} (.+)$/gm)].map(([, titulo]) =>
    titulo
      .toLowerCase()
      .replace(/[^\p{L}\p{N} -]/gu, '')
      .replaceAll(' ', '-'),
  )
  for (const [, ancora] of LEIAME.matchAll(/\]\(#([^)]+)\)/g)) {
    assert.ok(titulos.includes(ancora), `#${ancora} goes nowhere`)
  }
})

test('the pictures it moves weigh less than 3 MB each, and stop for who asked', () => {
  const [figura] = LEIAME.match(/<picture>[\s\S]*?<\/picture>/)
  const animadas = [...figura.matchAll(/"(docs\/[^"]+\.gif)"/g)].map((m) => m[1])
  assert.equal(animadas.length, 2)
  for (const arquivo of animadas) {
    assert.ok(statSync(join(RAIZ, arquivo)).size < 3_000_000, arquivo)
    assert.ok(figura.includes(arquivo.replace('.gif', '.png')), `${arquivo} has no still`)
  }
  // The first source that fits is the one used: the still ones come before the others.
  assert.ok(figura.lastIndexOf('prefers-reduced-motion') < figura.indexOf('.gif'))
  assert.match(figura, /alt="[^"]{40,}"/)
})
