// WHAT THE TABLE SHOWS, asked of the same code the page runs. What holds for any table is
// asked of the published one. Where a company is named it comes from the sample, whose rows
// are real and do not change on the Monday the company files again.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { AMOSTRA, deUmTexto } from './amostra.mjs'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const lerJson = (rel) => JSON.parse(readFileSync(join(RAIZ, rel), 'utf8'))
const modulo = (nome) => import(pathToFileURL(join(RAIZ, 'lib', nome)).href)
const {
  abertura,
  acha,
  avisosDe,
  cartao,
  celulaDe,
  filtrar,
  lugares,
  manchete,
  ordenar,
  outraJanela,
  porData,
  quantosRiscados,
  riscadosDoTopo,
  valorNaOrdem,
} = await modulo('tabela.ts')
const { formatosDe } = await modulo('formatos.ts')

const { empresas, exercicio } = lerJson('conteudo/empresas.json')
const DA_AMOSTRA = deUmTexto(AMOSTRA).empresas
const [PT, EN] = ['conteudo/indicadores.json', 'conteudo/en/indicadores.json'].map(lerJson)
const { avisos } = PT
const HOMES = ['conteudo/site.json', 'conteudo/en/site.json'].map((c) => lerJson(c).home)
const pt = formatosDe('pt-BR', PT.grandezas)
const en = formatosDe('en', EN.grandezas)

/** A row like the others, for the test to change one thing in it. */
const linha = (diferente = {}) => ({
  nome: 'COMPANHIA COMUM S.A.',
  tickers: ['COMU3'],
  codigoDeclarado: null,
  encerrados: [],
  fimIgnorado: [],
  mercado: null,
  registroCanceladoEm: null,
  exercicio,
  base: 'consolidado',
  escala: 'declarada',
  receita: 1,
  indicadores: {},
  ...diferente,
})
const avisosDaLinha = (diferente) => avisosDe(linha(diferente), PT, exercicio, pt)

test('a number that is not comparable never comes first, in either direction', () => {
  for (const coluna of ['margemLiquida', 'margemOperacional', 'retornoSobrePatrimonio']) {
    for (const desc of [true, false]) {
      const ordem = ordenar(empresas, coluna, desc).map((c) => c.indicadores[coluna])
      const compete = ordem.map((i) => i.valor !== null && !i.alerta)
      // All that compete, and only then the ones that do not.
      assert.equal(compete.lastIndexOf(true) + 1, compete.filter(Boolean).length, coluna)
      const valores = ordem.filter((_, n) => compete[n]).map((i) => i.valor)
      assert.deepEqual(
        valores,
        [...valores].sort((a, b) => (desc ? b - a : a - b)),
      )
    }
  }
  assert.ok(empresas.some((c) => c.indicadores.margemLiquida.alerta))
})

test('no company that owes more than it owns is in the ranking of return on equity', () => {
  const primeiras = ordenar(empresas, 'retornoSobrePatrimonio', true).slice(0, 20)
  for (const c of primeiras) assert.ok(c.patrimonio > 0, c.nome)
})

// ── the two readings ──────────────────────────────────────────────────────

const RETORNO = 'retornoSobrePatrimonio'
const COLUNAS = ['receita', ...Object.keys(empresas[0].indicadores)]

test('the naive ranking is the plain formula, false numbers and marked ones included', () => {
  for (const coluna of COLUNAS) {
    for (const desc of [true, false]) {
      const ordem = ordenar(empresas, coluna, desc, 'ingenua')
      const valores = ordem.map((c) => {
        const { valor, ingenuo } = celulaDe(c, coluna)
        return ingenuo ?? valor
      })
      const comNumero = valores.filter((v) => v !== null)
      assert.deepEqual(valores.slice(0, comNumero.length), comNumero, 'the blanks are at the end')
      assert.deepEqual(
        comNumero,
        [...comNumero].sort((a, b) => (desc ? b - a : a - b)),
        coluna,
      )
    }
  }
  // Whoever is in first place there is not in the other one at all.
  const [campea] = ordenar(empresas, RETORNO, true, 'ingenua')
  assert.ok(campea.patrimonio < 0 && campea.lucro < 0)
  assert.equal(valorNaOrdem(campea, RETORNO), null)
  assert.ok(valorNaOrdem(campea, RETORNO, 'ingenua') > 1)
})

test('without saying which, the reading is the checked one', () => {
  assert.deepEqual(ordenar(empresas, RETORNO, true), ordenar(empresas, RETORNO, true, 'conferida'))
  assert.notDeepEqual(ordenar(empresas, RETORNO, true), ordenar(empresas, RETORNO, true, 'ingenua'))
})

test('the count is of the numbers struck out, revenue included', () => {
  const texto = JSON.stringify(empresas)
  assert.equal(quantosRiscados(empresas), texto.match(/"ingenuo":/g).length)
  const padtec = DA_AMOSTRA.filter((c) => c.tickers.includes('PDTC3'))
  assert.equal(quantosRiscados(padtec), 2) // the revenue and the growth
})

test('who lost a place at the top is who would have had it, in the order on screen', () => {
  for (const [coluna, desc, alguem] of [
    [RETORNO, true, true],
    ['receita', true, false], // Padtec, in thousands, is among the smallest
    ['alavancagem', false, true],
    ['margemLiquida', true, true],
  ]) {
    const dez = ordenar(DA_AMOSTRA, coluna, desc, 'ingenua').slice(0, 10)
    const caidos = riscadosDoTopo(DA_AMOSTRA, coluna, desc, 10)
    assert.equal(caidos.length > 0, alguem, coluna)
    // In the order of the naive ranking, and nobody that is still in the other.
    assert.deepEqual(
      caidos,
      dez.filter((c) => celulaDe(c, coluna).ingenuo !== undefined),
    )
  }
  assert.deepEqual(riscadosDoTopo(empresas, 'empresa', true, 10), [])
  assert.deepEqual(riscadosDoTopo([], RETORNO, true, 10), [])
})

test('the place of a company is the one in the whole ranking, and only if it competes', () => {
  for (const leitura of ['conferida', 'ingenua']) {
    const [ordem, lugar] = [ordenar, lugares].map((f) => f(empresas, RETORNO, true, leitura))
    const competem = ordem.filter((c) => valorNaOrdem(c, RETORNO, leitura) !== null)
    assert.deepEqual(
      [...lugar.keys()],
      competem.map((c) => c.cnpj),
    )
    assert.deepEqual(
      [...lugar.values()],
      competem.map((_, i) => i + 1),
    )
  }
  const [campea] = ordenar(empresas, RETORNO, true, 'ingenua')
  assert.equal(lugares(empresas, RETORNO, true, 'ingenua').get(campea.cnpj), 1)
  assert.equal(lugares(empresas, RETORNO, true, 'conferida').get(campea.cnpj), undefined)
  // By name there is no ranking.
  assert.equal(lugares(empresas, 'empresa', false, 'conferida').size, 0)
})

test('the headline is of whoever the data puts there, and there is none when it stops holding', () => {
  const [primeira, segunda] = ordenar(empresas, RETORNO, true, 'ingenua')
  const { campea, retorno, prejuizo } = manchete(empresas)
  assert.equal(campea, primeira)
  assert.equal(retorno, primeira.indicadores[RETORNO].ingenuo)
  assert.equal(prejuizo, -primeira.lucro)
  assert.equal(manchete(empresas.filter((c) => c !== primeira)).campea, segunda)

  // With nobody refused, first place is a real return, and the sentence would be a lie.
  const semRecusa = empresas.filter((c) => c.indicadores[RETORNO].ingenuo === undefined)
  assert.equal(manchete(semRecusa), null)
  // The same company with its equity back on the right side: nothing struck out.
  const recuperada = {
    ...primeira,
    indicadores: { ...primeira.indicadores, [RETORNO]: { valor: 700 } },
  }
  assert.equal(manchete([recuperada, ...empresas]), null)
  // And refused for another reason, "owes more than it has" would not be the reason.
  const deOutroMotivo = {
    ...primeira,
    indicadores: {
      ...primeira.indicadores,
      [RETORNO]: { valor: null, motivo: 'escala-indefinida', ingenuo: 700 },
    },
  }
  assert.equal(manchete([deOutroMotivo, ...empresas]), null)
  assert.equal(manchete([{ ...primeira, lucro: 1 }]), null)
})

test('the page and the card say the same finding, or neither says any', () => {
  const [campea] = ordenar(empresas, RETORNO, true, 'ingenua')
  const mil = { ...campea, lucro: -1_371_831_000 }
  mil.indicadores = {
    ...campea.indicadores,
    [RETORNO]: { valor: null, motivo: 'patrimonio-negativo', ingenuo: 700.5 },
  }
  const casos = [
    [PT, HOMES[0], pt, '70.050,0%', 'R$ 1,37 bilhão'],
    [EN, HOMES[1], en, '70,050.0%', 'R$ 1.37 billion'],
  ]
  for (const [glossario, home, f, retorno, prejuizo] of casos) {
    const { titulo, subtitulo } = abertura([mil], glossario, home, f)
    const dito = cartao([mil], glossario, f)
    assert.ok(titulo.includes(prejuizo) && subtitulo.includes(retorno), titulo)
    // Whose number it is: the headline speaks of a winner that is not on the first screen.
    assert.ok(subtitulo.includes(mil.nome), subtitulo)
    assert.equal(dito.numero, retorno)
    assert.ok(dito.frases.join(' ').includes(prejuizo))
    // Read out loud it is the whole card, and it says that the number does not hold.
    for (const parte of [dito.rotulo, retorno, glossario.leitura.riscado, ...dito.frases]) {
      assert.ok(dito.alt.includes(parte), parte)
    }
    assert.doesNotMatch(titulo + subtitulo + dito.alt, /[{}]/)

    const semPrejuizo = [{ ...mil, lucro: 1 }]
    assert.equal(cartao(semPrejuizo, glossario, f), null)
    assert.deepEqual(abertura(semPrejuizo, glossario, home, f), {
      titulo: home.titulo,
      subtitulo: home.subtitulo,
    })
  }
})

test('an amount in a sentence is written out, with the plural of each language', () => {
  assert.equal(pt.porExtenso(465_085_000), '465 milhões')
  assert.equal(pt.porExtenso(1_371_831_000), '1,37 bilhão')
  assert.equal(pt.porExtenso(27_135_104_000), '27,1 bilhões')
  assert.equal(en.porExtenso(465_085_000), '465 million')
  assert.equal(en.porExtenso(1_371_831_000), '1.37 billion')
})

test('a company is found by name, by code, by an old code and by what it typed', () => {
  const achadas = (busca) => filtrar(DA_AMOSTRA, busca).map((c) => c.nome)
  assert.deepEqual(achadas(' petr4 '), ['PETROLEO BRASILEIRO S.A. PETROBRAS'])
  assert.deepEqual(achadas('CPLE6'), ['CIA PARANAENSE DE ENERGIA - COPEL'])
  assert.deepEqual(achadas('4030'), ['CIA SIDERURGICA NACIONAL'])
  assert.equal(achadas('nenhuma tem este nome').length, 0)
  // The very same list, which is how the table knows there is no filter on.
  assert.equal(filtrar(DA_AMOSTRA, ' '), DA_AMOSTRA)
})

test('a name is found the way people write it, and not only the way the CVM shortens it', () => {
  for (const [busca, nome, esperado] of [
    ['banco do brasil', 'BCO BRASIL S.A.', true],
    ['Companhia Siderúrgica Nacional', 'CIA SIDERURGICA NACIONAL', true],
    ['cia siderurgica', 'CIA SIDERURGICA NACIONAL', true],
    ['nacional siderurgica', 'CIA SIDERURGICA NACIONAL', true],
    ['itau', 'ITAU UNIBANCO HOLDING S.A.', true],
    ['banco do brasil', 'BRASIL TERRENOS HOLDING S.A.', false],
    ['itub4', 'ITAU UNIBANCO HOLDING S.A.', false],
  ]) {
    assert.equal(acha(busca, [nome]), esperado, busca)
  }
  assert.ok(acha('itub4', ['ITAU UNIBANCO HOLDING S.A.', 'ITUB3 ITUB4']))
})

test('a company is found without the accents nobody types', () => {
  const achadas = (busca) => filtrar(DA_AMOSTRA, busca).flatMap((c) => c.tickers)
  assert.deepEqual(achadas('raizen'), ['RAIZ4'])
  assert.deepEqual(achadas('servicos de telecomunicacoes'), ['BRST3'])
  assert.deepEqual(achadas('RAÍZEN'), ['RAIZ4'])
})

test('by name, the accent does not send a company to the end', () => {
  const nomes = ['ZETA S.A.', 'Élan S.A.', 'ALFA S.A.', 'FAROL S.A.'].map((nome) => linha({ nome }))
  const emOrdem = (desc) => ordenar(nomes, 'empresa', desc).map((c) => c.nome[0])
  assert.deepEqual(emOrdem(false), ['A', 'É', 'F', 'Z']) // by code point É is after Z
  assert.deepEqual(emOrdem(true), ['Z', 'F', 'É', 'A'])
})

test('a row says what makes it different, and a row like the others says nothing', () => {
  assert.deepEqual(avisosDaLinha(), [])
  for (const [diferente, esperado] of [
    // Relative to the year of the others, that is not always 2025.
    [{ exercicio: `${Number(exercicio.slice(0, 4)) + 1}-03-31` }, /^exercício até 31\/03\/\d{4}$/],
    [
      { exercicio: `${Number(exercicio.slice(0, 4)) - 1}-12-31` },
      /^exercício até 31\/12\/\d{4}, o último que entregou$/,
    ],
    [{ base: 'individual' }, 'demonstração individual'],
    [{ escala: 'corrigida' }, avisos.escalaCorrigida],
    [{ escala: 'indefinida' }, avisos.escalaIndefinida],
    [{ codigoDeclarado: '' }, 'não declarou código'],
    [{ codigoDeclarado: '4030' }, 'no lugar do código, declarou “4030”'],
    [{ mercado: 'Balcão Organizado' }, 'ficha declara balcão organizado'],
    [{ mercado: 'Balcão Não-Organizado' }, 'ficha declara balcão não organizado'],
    [{ encerrados: [{ codigo: 'BRFS3', em: '2025-09-22' }] }, 'BRFS3 até 22/09/2025'],
    [
      {
        encerrados: [
          { codigo: 'YBRA3', em: '2025-01-24' },
          { codigo: 'YBRA4', em: '2025-01-24' },
        ],
      },
      'YBRA3 YBRA4 até 24/01/2025',
    ],
    [{ registroCanceladoEm: '2026-09-01' }, 'registro na CVM cancelado em 01/09/2026'],
  ]) {
    const [dito, ...resto] = avisosDaLinha(diferente)
    assert.deepEqual(resto, [])
    if (esperado instanceof RegExp) assert.match(dito, esperado)
    else assert.equal(dito, esperado)
  }
  // A date in the form that was not followed is on the receipt, where there is room to say
  // what it is. On the row it read as if the company were gone.
  assert.deepEqual(avisosDaLinha({ fimIgnorado: [{ codigo: 'RAIZ4', em: '2021-09-10' }] }), [])
})

test('small is not zero: the amount is in a unit where it can be read', () => {
  for (const [valor, esperado] of [
    [497_549_000_000, '497,5 bi'],
    [999_700_000, '1,0 bi'],
    [291_854_000, '292 mi'],
    [1_134_000, '1,1 mi'],
    [659_000, '659 mil'],
    [-29_000, '-29 mil'],
    [0, '0'],
  ]) {
    assert.equal(pt.reais(valor), esperado)
  }
  for (const { nome, receita } of empresas) {
    if (receita) assert.match(pt.reais(receita), /[1-9]/, nome)
  }
})

test('the English page writes numbers and dates the English way', () => {
  assert.equal(pt.indicador(0.2223, 'porcento'), '22,2%')
  assert.equal(en.indicador(0.2223, 'porcento'), '22.2%')
  assert.equal(pt.indicador(1.929, 'vezes'), '1,93')
  assert.equal(en.indicador(1.929, 'vezes'), '1.93')
  assert.equal(en.reais(497_549_000_000), '497.5 bn')
  assert.equal(en.reais(291_854_000), '292 m')
  assert.equal(pt.entregue(-8_274_986), '-8.274.986')
  assert.equal(en.entregue(953178.072952516), '953,178.073')
  // The month in words: 10/09 would be October to an American.
  assert.equal(pt.data('2021-09-10'), '10/09/2021')
  assert.equal(en.data('2021-09-10'), 'Sep 10, 2021')
  assert.equal(en.data('2026-03-05'), 'Mar 5, 2026')
  // The first day of a year is where the time zone would show.
  assert.equal(pt.data('2026-01-01'), '01/01/2026')
  const [raizen, ambipar] = ['RAIZ4', 'AMBP3'].map((codigo) =>
    DA_AMOSTRA.find((e) => e.tickers.includes(codigo)),
  )
  assert.deepEqual(avisosDe(raizen, EN, '2025-12-31', en), ['year to Mar 31, 2026'])
  assert.deepEqual(avisosDe(ambipar, EN, '2025-12-31', en), [
    'year to Dec 31, 2024, the newest it filed',
  ])
  assert.deepEqual(porData(raizen.fimIgnorado, EN.recibo.fimIgnorado, en), [
    'The registration form says RAIZ4 stopped trading on Sep 10, 2021, and gives no end of listing. The code stays here.',
  ])
  assert.deepEqual(avisosDe(linha({ mercado: 'Balcão Organizado' }), EN, exercicio, en), [
    'its form says organised over-the-counter',
  ])
})

test('a growth rate over other years brings the years', () => {
  assert.equal(outraJanela({ valor: 0.1, de: '2023-12-31', ate: '2025-12-31' }), '2023–2025')
  assert.equal(outraJanela({ valor: 0.1, de: '2021-12-31', ate: '2025-12-31' }), null)
  assert.equal(outraJanela({ valor: 0.1, de: '2022-03-31', ate: '2026-03-31' }), null)
  assert.equal(outraJanela({ valor: null, motivo: 'serie-curta' }), null)
})
