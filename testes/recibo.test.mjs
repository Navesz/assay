// THE RECEIPT AGAINST THE TABLE, for every cell that is published.
//
// `lib/recibo.ts` does the sum again from the filed digits. The answer in
// `empresas.json` was done in the collector, by other code, in reais. If the receipt
// cited a line the number did not come from, the two would not meet.
//
// WHAT IS TRUE OF EVERY RECEIPT is asked of the published ones. The digits of one company
// are asked of the sample: here they were the published ones too, and the first Monday with
// a new filing of Petrobras would have opened a pull request that could not be merged.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const lerJson = (rel) => JSON.parse(readFileSync(join(RAIZ, rel), 'utf8'))
const { contaIngenua, enderecoDaEntrega, enderecoDoRecibo, lerEndereco, reciboDe } = await import(
  pathToFileURL(join(RAIZ, 'lib', 'recibo.ts')).href
)
const { celulaDe } = await import(pathToFileURL(join(RAIZ, 'lib', 'tabela.ts')).href)
const { enderecoDaEntrega: doIndice } = await import(
  pathToFileURL(join(RAIZ, 'ferramental', 'derivar.mjs')).href
)

const { formatosDe } = await import(pathToFileURL(join(RAIZ, 'lib', 'formatos.ts')).href)
const { AMOSTRA, deUmTexto } = await import('./amostra.mjs')
const { grandezas, lista, semNumero } = lerJson('conteudo/indicadores.json')
const f = formatosDe('pt-BR', grandezas)
const { empresas } = lerJson('conteudo/empresas.json')
const { recibos } = lerJson('conteudo/recibos.json')
const INDICADORES = Object.keys(empresas[0].indicadores)
const COLUNAS = ['receita', ...INDICADORES]

const DA_AMOSTRA = deUmTexto(AMOSTRA)
const cia = (nome) => DA_AMOSTRA.empresas.find((e) => e.nome.startsWith(nome))
const recibo = (nome, coluna) => reciboDe(coluna, DA_AMOSTRA.recibos[cia(nome).cnpj])
const digitos = (parcelas) => parcelas.map((p) => [p.operacao, p.linha.conta, p.linha.valor])

/** The same number, done twice. A growth rate is kept with ten decimals: see `taxaAnual`. */
const mesmo = (coluna, conta, valor) =>
  Math.abs(conta - valor) <= (coluna === 'crescimentoDeReceita' ? 0.6e-10 : Math.abs(valor) * 1e-12)

test('every company has its receipt, and no receipt is left over', () => {
  assert.deepEqual(
    Object.keys(recibos),
    empresas.map((e) => e.cnpj),
  )
  for (const { nome, cnpj, exercicio } of empresas) {
    assert.equal(recibos[cnpj].entregas.at(-1).refer, exercicio, nome)
  }
})

test('the arithmetic of every receipt gives the number in the cell', () => {
  let conferidos = 0
  for (const { nome, cnpj, receita, indicadores } of empresas) {
    for (const coluna of COLUNAS) {
      const valor = coluna === 'receita' ? receita : indicadores[coluna].valor
      if (valor === null) continue
      const { conta } = reciboDe(coluna, recibos[cnpj])
      assert.ok(mesmo(coluna, conta, valor), `${nome}, ${coluna}: ${conta} and ${valor}`)
      // The receipt prints its own sum. A difference in the last bit must not become a
      // different last digit on the paper.
      const unidade = lista.find((i) => i.chave === coluna)?.unidade
      const escrito = (v) => (unidade ? f.indicador(v, unidade) : f.reais(v))
      assert.equal(escrito(conta), escrito(valor), `${nome}, ${coluna}`)
      conferidos++
    }
  }
  // Two thousand cells, and not a loop that went past all of them.
  assert.ok(conferidos > empresas.length * 6, `only ${conferidos} cells`)
})

test('the receipt of an empty cell has the line that explains the reason', () => {
  const linhaDe = (r, quantia) => r.parcelas.find((p) => p.quantia === quantia).linha
  const conferir = {
    'patrimonio-negativo': (r) => linhaDe(r, 'patrimonio').valor < 0,
    'patrimonio-zero': (r) => linhaDe(r, 'patrimonio').valor === 0,
    'receita-zero': (r) => linhaDe(r, 'receita').valor === 0 && r.conta === null,
    'receita-negativa': (r) => linhaDe(r, 'receita').valor < 0,
    'sem-passivo-circulante': (r) => linhaDe(r, 'passivoCirculante').valor === 0,
    'conta-diferente': (r) => r.parcelas.some((p) => p.linha.outra),
    'serie-curta': (r) => r.parcelas.length === 1,
    'um-ano-nesta-base': (r) => r.parcelas.length === 1 && r.foraDaConta.length === 0,
    'receita-sem-base': (r) => r.parcelas.some((p) => p.linha.valor <= 0),
    'escala-indefinida': (r) => r.parcelas.every((p) => p.entrega.vezes === null),
    'linhas-em-conflito': (r) => r.parcelas.some((p) => p.linha?.outroValor !== undefined),
    'conta-ausente': (r) => r.parcelas.some((p) => p.linha === null),
  }
  // Also the reasons nobody has this year: the first company to bring one would find the
  // suite without a word for it.
  assert.deepEqual(Object.keys(conferir).sort(), semNumero.motivos.map((m) => m.chave).sort())
  for (const { nome, cnpj, indicadores } of empresas) {
    for (const [coluna, { motivo }] of Object.entries(indicadores)) {
      if (!motivo) continue
      assert.ok(conferir[motivo], `no check for "${motivo}", in ${nome}`)
      assert.ok(conferir[motivo](reciboDe(coluna, recibos[cnpj])), `${nome}, ${coluna}: ${motivo}`)
    }
  }
})

/**
 * The README has a line for each. One that nobody has this year is not a defect; a new one
 * is a rule somebody has to write down before it is published.
 */
const POR_QUE_RISCA = [
  ...['patrimonio-negativo', 'receita-negativa', 'receita-sem-base', 'conta-diferente'],
  ...['escala-indefinida', 'escala', 'outra-medida'],
]

test('every number struck out is the unchecked sum of the lines on its receipt', () => {
  for (const companhia of empresas) {
    for (const coluna of COLUNAS) {
      const { ingenuo, valor, motivo, correcao } = celulaDe(companhia, coluna)
      const conta = contaIngenua(coluna, recibos[companhia.cnpj])
      const onde = `${companhia.nome}, ${coluna}`
      if (ingenuo === undefined) {
        // Nothing struck out, and the formula with nothing checked gives the same number.
        if (valor !== null) assert.ok(mesmo(coluna, conta, valor), onde)
        continue
      }
      assert.ok(mesmo(coluna, conta, ingenuo), `${onde}: ${conta}`)
      // Refused with a reason, or put right with what was done to it. Never one with neither.
      assert.equal(valor === null, motivo !== undefined, onde)
      assert.equal(valor !== null, correcao !== undefined, onde)
      assert.ok(POR_QUE_RISCA.includes(motivo ?? correcao), `${onde}: ${motivo ?? correcao}`)
    }
  }
})

test('the sum the table refuses is on the receipt: a loss over a negative equity', () => {
  const { parcelas, conta } = recibo('B100', 'retornoSobrePatrimonio')
  assert.deepEqual(digitos(parcelas), [
    ['', '3.11', -465_085],
    ['÷', '2.03', -746],
  ])
  assert.equal((conta * 100).toFixed(1), '62343.8')
  assert.equal(cia('B100').indicadores.retornoSobrePatrimonio.valor, null)
})

test('leverage adds the two liabilities before dividing', () => {
  const { parcelas } = recibo('PETROLEO BRASILEIRO', 'alavancagem')
  assert.deepEqual(digitos(parcelas), [
    ['', '2.01', 198_368_000],
    ['+', '2.02', 607_434_000],
    ['÷', '2.03', 417_587_000],
  ])
})

test('a growth rate cites two filings, and names the years it goes past', () => {
  const { parcelas, taxa, foraDaConta } = recibo('CONSTRUTORA TENDA', 'crescimentoDeReceita')
  assert.deepEqual(
    parcelas.map((p) => [p.operacao, p.entrega.refer, p.linha.valor, p.entrega.documento]),
    [
      ['', '2025-12-31', 4_173_389, 155_118],
      ['÷', '2021-12-31', 2_539_954, 112_437], // the second version of it
    ],
  )
  assert.equal(taxa.anos, 4)
  assert.equal(taxa.vezes.toFixed(4), (4_173_389 / 2_539_954).toFixed(4))
  assert.deepEqual(
    foraDaConta.map((e) => e.refer.slice(0, 4)),
    ['2022', '2023', '2024'],
  )
})

test('a growth rate leaves out the years when the account was something else', () => {
  const { parcelas, taxa, foraDaConta } = recibo('IRB', 'crescimentoDeReceita')
  assert.equal(parcelas[1].entrega.refer, '2023-12-31')
  assert.equal(taxa.anos, 2)
  assert.deepEqual(
    foraDaConta.map((e) => e.refer.slice(0, 4)),
    ['2021', '2022', '2024'],
  )
})

test('two ends in different scales meet in reais', () => {
  const entrega = (refer, escala, vezes, receita) => ({
    refer: `${refer}-12-31`,
    escala,
    vezes,
    receita,
    rotulo: 'Receita',
  })
  const { conta } = reciboDe('crescimentoDeReceita', {
    linhas: {},
    entregas: [entrega(2024, 'UNIDADE', 1, 2_000_000), entrega(2025, 'MIL', 1000, 3_000)],
  })
  assert.equal(conta, 0.5)
  // Nobody knows which scale is right: no sum.
  const { conta: semEscala } = reciboDe('crescimentoDeReceita', {
    linhas: {},
    entregas: [entrega(2024, 'UNIDADE', null, 2), entrega(2025, 'MIL', null, 3)],
  })
  assert.equal(semEscala, null)
})

test('an account filed with two values gives no sum', () => {
  const linhas = {
    lucro: { conta: '3.11', rotulo: 'Lucro', valor: 1 },
    patrimonio: { conta: '2.03', rotulo: 'Patrimônio', valor: 2, outroValor: 3 },
  }
  assert.equal(reciboDe('retornoSobrePatrimonio', { linhas, entregas: [{}] }).conta, null)
})

test('the address of a receipt opens the same receipt, by any code of the company', () => {
  const abrir = (endereco, companhias = DA_AMOSTRA.empresas) => {
    const lido = lerEndereco(endereco, companhias, COLUNAS)
    return lido?.companhia ? [lido.companhia.nome, lido.coluna] : null
  }
  for (const companhia of empresas) {
    for (const coluna of COLUNAS) {
      const endereco = enderecoDoRecibo(companhia, coluna)
      assert.deepEqual(abrir(endereco, empresas), [companhia.nome, coluna])
    }
  }
  const petrobras = [cia('PETROLEO BRASILEIRO').nome, 'margemLiquida']
  assert.deepEqual(abrir('#PETR3/margemLiquida'), petrobras)
  assert.deepEqual(abrir('#petr4/margemLiquida'), petrobras)
  assert.deepEqual(abrir('#33000167000101/margemLiquida'), petrobras)
  assert.deepEqual(abrir('#BRFS3/receita'), ['BRF S.A.', 'receita'])
  for (const outro of ['', '#', '#PETR4', '#PETR4/preco', '#XXXX3/receita', '#PETR4/receita/x']) {
    assert.equal(abrir(outro), null, outro)
  }
})

test('an address of a receipt of nobody in the table still says whose it asks for', () => {
  const ler = (endereco) => lerEndereco(endereco, empresas, COLUNAS)
  assert.deepEqual(ler('#itub4/margemLiquida'), {
    codigo: 'ITUB4',
    companhia: null,
    coluna: 'margemLiquida',
  })
  // What is not the address of a receipt asks for none: a section of the page, a column
  // that does not exist, and whatever somebody writes to see it on the screen.
  for (const outro of ['#data', '#fora-plano-de-banco', '#ITUB4/preco', '#<b>x</b>/receita']) {
    assert.equal(ler(outro), null, outro)
  }
  assert.equal(ler(`#${'A'.repeat(500)}/receita`), null)
})

test('the page and the collector agree on where the CVM keeps a filing', () => {
  assert.equal(enderecoDaEntrega(155122), doIndice(155122).replace('http://', 'https://'))
})
