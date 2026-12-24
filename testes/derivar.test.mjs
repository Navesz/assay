// THE RULES THAT TURN THE CVM'S ROWS INTO NUMBERS, each with the filing that broke
// it. The rows are in `cvm-amostra.txt`, copied from the real files, and the
// expected values were read from those same rows by hand: 26,624,721 in thousands is
// 26,624,721,000.
//
// Every rule has the case it has to catch and a neighbour it has to leave alone. A
// rule that blanked everything would pass the first half of each test.
//
// WHERE NO FILING SHOWS THE CASE, the test changes one line of the sample, and says
// so. `comTroca` fails when the line is not there, so that a case cannot go quiet
// because somebody cut the sample again.
//
// No network and no cache: this runs in CI, on both systems.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const {
  anoCompleto,
  derivar,
  entregasDoAno,
  escrever,
  fatoresDeEscala,
  foraDaConta,
  lerCsv,
  quantia,
} = await import(pathToFileURL(join(RAIZ, 'ferramental', 'derivar.mjs')).href)

const AMOSTRA = readFileSync(join(RAIZ, 'testes', 'cvm-amostra.txt'), 'utf8')

/** The sample as the CVM serves it: a set of latin-1 files, one per section. */
function arquivos(texto) {
  const secoes = new Map()
  for (const secao of texto.split(/^## /m).slice(1)) {
    const [nome, ...linhas] = secao.trimEnd().split('\n')
    secoes.set(nome, linhas.join('\r\n'))
  }
  return {
    // A section the sample does not have is a file with only the header.
    ler: (nome) => Buffer.from(secoes.get(nome) ?? 'CNPJ_CIA;CD_CONTA', 'latin1'),
  }
}

const ANOS = [2021, 2022, 2023, 2024, 2025, 2026]
const deUmTexto = (texto) => {
  const zip = arquivos(texto)
  return derivar({
    dfp: new Map(ANOS.map((ano) => [ano, zip])),
    fca: new Map([[2026, zip]]),
    cadastro: zip.ler('cad_cia_aberta.csv'),
    ano: 2025,
  })
}

/** The sample with one passage changed, in every place where it appears. */
function comTroca(...trocas) {
  let texto = AMOSTRA
  for (const [de, para] of trocas) {
    assert.ok(texto.includes(de), `the sample no longer has: ${de}`)
    texto = texto.replaceAll(de, para)
  }
  return texto
}

const CONJUNTO = deUmTexto(AMOSTRA)
const na = (conjunto, nome) => {
  const achada = conjunto.empresas.find((e) => e.nome.startsWith(nome))
  assert.ok(achada, `${nome} is not in the table`)
  return achada
}
const cia = (nome) => na(CONJUNTO, nome)
const deFora = (nome, conjunto = CONJUNTO) =>
  conjunto.foraDoConjunto.find((e) => e.nome.startsWith(nome))

/** Equal to the last decimal the table prints, and one more. */
const quase = (obtido, esperado, casas = 4) =>
  assert.equal(Number(obtido?.toFixed(casas)), esperado)

// ── 1. two years in one file ──────────────────────────────────────────────

test('the year on the statement is the one that counts, not the year before', () => {
  const petrobras = cia('PETROLEO BRASILEIRO')
  assert.equal(petrobras.lucro, 110_605_000_000) // the other row says 37,009,000
  assert.equal(petrobras.receita, 497_549_000_000)
  quase(petrobras.indicadores.margemLiquida.valor, 0.2223)
  quase(petrobras.indicadores.liquidezCorrente.valor, 0.7059)
  quase(petrobras.indicadores.alavancagem.valor, 1.9297)
})

test('only the newest version of a filing is read', () => {
  // Inter & Co has both versions of 2021 in the file, with equal numbers. To see
  // which one is read, version 1 gets another number here, and the last place in the
  // index: the order of the rows is not what says which one is newer.
  const linha = (versao, valor) =>
    `42.737.954/0001-21;2021-12-31;${versao};INTER & CO, INC.;REAL;MIL;2021-12-31;3.01;` +
    `Receita de Venda de Bens e/ou Serviços;${valor}`
  const indice = AMOSTRA.match(
    /^42\.737\.954\/0001-21;2021-12-31;\d;INTER & CO, INC\.;\d{6};.*\n/gm,
  )
  assert.deepEqual(
    indice.map((l) => l.split(';')[2]),
    ['1', '1', '2'],
  )
  const texto = comTroca(
    [linha(1, 542569), linha(1, 1)],
    [indice.join(''), indice.toReversed().join('')],
  )
  const inter = entregasDoAno(2021, arquivos(texto)).find((e) => e.cnpj === '42.737.954/0001-21')
  assert.equal(inter.versao, 2)
  const receita = inter.consolidado.exercicio.get('3.01')
  assert.equal(receita.valor, 542_569_000)
  assert.ok(!receita.emConflito)
})

test('the same account with two values is nobody\u2019s number; the same row twice is fine', () => {
  const terrenos = entregasDoAno(2025, arquivos(AMOSTRA)).find((e) =>
    e.nome.startsWith('BRASIL TERRENOS'),
  )
  assert.deepEqual(quantia(terrenos.consolidado, 'patrimonio', 'x'), {
    valor: null,
    motivo: 'linhas-em-conflito',
  })
  assert.equal(quantia(terrenos.consolidado, 'ativoTotal', 'x').valor, 8_051_462_000)

  // What it does to a company of the table: only the numbers that depend on it.
  const linha = /^.*PETROLEO BRASILEIRO.*;REAL;MIL;2025-12-31;3\.01;.*;497549000$/m.exec(AMOSTRA)[0]
  const { receita, indicadores } = na(
    deUmTexto(comTroca([linha, `${linha}\n${linha.replace('497549000', '1')}`])),
    'PETROLEO BRASILEIRO',
  )
  assert.equal(receita, null)
  assert.equal(indicadores.margemLiquida.motivo, 'linhas-em-conflito')
  assert.equal(indicadores.crescimentoDeReceita.motivo, 'linhas-em-conflito')
  quase(indicadores.retornoSobrePatrimonio.valor, 0.2649)
})

// ── 2. an account is its label ────────────────────────────────────────────

test('an insurer has no operating margin, and keeps what its chart does have', () => {
  const irb = cia('IRB')
  // 3.05 of an insurer is "Outras Receitas e Despesas Operacionais": 10,788, which
  // over the revenue gave the 0.2% the table used to show.
  const { ingenuo, ...margem } = irb.indicadores.margemOperacional
  assert.deepEqual(margem, { valor: null, motivo: 'conta-diferente' })
  quase(ingenuo, Number((10_788 / 5_211_349).toFixed(4)))
  assert.equal(irb.lucro, 390_945_000)
  quase(irb.indicadores.margemLiquida.valor, 0.075)
  quase(irb.indicadores.retornoSobrePatrimonio.valor, 0.074)
  assert.equal(cia('BB SEGURIDADE').indicadores.margemOperacional.motivo, 'conta-diferente')
  quase(cia('TIM').indicadores.margemOperacional.valor, 0.2383)
})

test('the profit of an insurer comes from 3.13, not from the continuing operations', () => {
  // The two have been equal so far, so the sample is changed to tell them apart.
  const linha = 'Resultado Líquido das Operações Continuadas;390945'
  const conjunto = deUmTexto(comTroca([linha, linha.replace('390945', '1')]))
  assert.equal(na(conjunto, 'IRB').lucro, 390_945_000)
})

test('a bank is out, with the label that says so', () => {
  assert.deepEqual(deFora('BCO BRASIL'), {
    cnpj: '00.000.000/0001-91',
    nome: 'BCO BRASIL S.A.',
    exercicio: '2025-12-31',
    motivo: 'plano-de-banco',
    detalhe: 'Receitas de Intermediação Financeira',
  })
})

test('the old chart of the banks looks like the ordinary one at 1.01, and is not', () => {
  // The individual statement of BTG: 1.01 is "Ativo Circulante", which was all the
  // old check asked, and 2.03 is "Resultados de Exercícios Futuros".
  const btg = entregasDoAno(2025, arquivos(AMOSTRA)).find((e) => e.nome.startsWith('BCO BTG'))
  assert.ok(quantia(btg.individual, 'ativoCirculante', 'x').valor > 0)
  for (const nome of ['patrimonio', 'receita', 'operacional', 'passivoNaoCirculante']) {
    assert.equal(quantia(btg.individual, nome, 'x').motivo, 'conta-diferente', nome)
  }
  // The profit exists in that chart, two codes below: 3.11 is the reversal of the
  // interest on equity, and 3.13 is the profit.
  assert.equal(quantia(btg.individual, 'lucro', 'x').rotulo, 'Lucro/Prejuízo do Período')
})

test('a label never seen before stops the collection and names the company', () => {
  assert.throws(
    () =>
      deUmTexto(
        comTroca([
          'MRS LOGISTICA S.A.;REAL;MIL;2025-12-31;2.03;Patrimônio',
          'MRS LOGISTICA S.A.;REAL;MIL;2025-12-31;2.03;Matrimônio',
        ]),
      ),
    /MRS LOGISTICA.*conta 2\.03.*"Matrimônio Líquido Consolidado".*nunca viu/s,
  )
  // Also in a company that is left out for another reason: the label is news anyway.
  assert.equal(deFora('CIA INDUSTRIAL SCHLOSSER').motivo, 'sem-acao-em-bolsa')
  assert.throws(
    () =>
      deUmTexto(
        AMOSTRA.replace(/(SCHLOSSER S\.A\.;REAL;MIL;2025-12-31;2\.03);[^;]+/, '$1;Outra Coisa'),
      ),
    /SCHLOSSER.*conta 2\.03.*nunca viu/s,
  )
})

// ── 3. consolidated or individual ─────────────────────────────────────────

test('a consolidated statement full of zeros gives way to the individual one', () => {
  const tim = cia('TIM')
  assert.equal(tim.base, 'individual')
  assert.equal(tim.receita, 26_624_721_000)
  quase(tim.indicadores.margemLiquida.valor, 0.162)
  quase(tim.indicadores.retornoSobrePatrimonio.valor, 0.1798)
  quase(tim.indicadores.liquidezCorrente.valor, 0.8857)
  quase(tim.indicadores.alavancagem.valor, 1.3747)
})

test('who files only the individual statement is in the table', () => {
  const assai = cia('SENDAS')
  assert.equal(assai.base, 'individual')
  assert.deepEqual(assai.tickers, ['ASAI3'])
  assert.equal(assai.receita, 77_307_000_000)
  quase(assai.indicadores.margemLiquida.valor, 0.0064)
  quase(assai.indicadores.retornoSobrePatrimonio.valor, 0.0895)
})

test('who files both is in the table by the consolidated one', () => {
  const petrobras = cia('PETROLEO BRASILEIRO')
  assert.equal(petrobras.base, 'consolidado')
  const individual = entregasDoAno(2025, arquivos(AMOSTRA)).find(
    (e) => e.cnpj === petrobras.cnpj,
  ).individual
  assert.notEqual(quantia(individual, 'receita', 'x').valor, petrobras.receita)
})

test('the revenue series of a company never mixes the two bases', () => {
  // Rio Paranapanema had a real consolidated statement in 2021, 1,346,811 of revenue,
  // and one full of zeros in 2025. Its 2025 is the individual one, so its 2021 is too.
  const { base, indicadores } = cia('RIO PARANAPANEMA')
  assert.equal(base, 'individual')
  assert.equal(indicadores.crescimentoDeReceita.de, '2021-12-31')
  quase(
    indicadores.crescimentoDeReceita.valor,
    Number(((1_259_476 / 1_316_729) ** (1 / 4) - 1).toFixed(4)),
  )
})

test('zeros in both statements is a reason to be out, not a company with nothing', () => {
  const conjunto = deUmTexto(
    comTroca([
      'TIM S.A.;REAL;MIL;2025-12-31;1;Ativo Total;56939179',
      'TIM S.A.;REAL;MIL;2025-12-31;1;Ativo Total;0',
    ]),
  )
  assert.equal(deFora('TIM', conjunto).motivo, 'demonstracao-zerada')
})

// ── 4. the scale ──────────────────────────────────────────────────────────

test('thousands declared as units are read as thousands, in every amount', () => {
  const padtec = cia('PADTEC')
  assert.equal(padtec.escala, 'corrigida')
  assert.equal(padtec.receita, 291_854_000)
  assert.equal(padtec.lucro, 6_961_000)
  assert.equal(padtec.patrimonio, 134_974_000)
  assert.equal(padtec.ativoTotal, 653_086_000)
  // 343,740 to 291,854 in four years. It used to say -82.9% a year.
  quase(padtec.indicadores.crescimentoDeReceita.valor, -0.0401)
})

test('a company that really changed the scale is left alone', () => {
  // Prompt declared units until 2022 and thousands from 2023 on, and its values
  // followed: 122,983 became 123.
  const prompt = cia('PROMPT')
  assert.equal(prompt.escala, 'declarada')
  assert.equal(prompt.ativoTotal, 85_000)
})

test('when nobody can tell which scale is wrong, the money is blank and the ratios stay', () => {
  // Three years in units against two in thousands, with the same digits.
  const nts = ANOS.slice(0, 5).map(
    (ano) => entregasDoAno(ano, arquivos(AMOSTRA)).find((e) => e.nome.includes('NTS')).individual,
  )
  assert.equal(fatoresDeEscala(nts), null)

  // Padtec without its first two years is the same doubt: one year against two.
  const semOsPrimeiros = AMOSTRA.replace(
    /^02\.365\.069\/0001-44;202[12]-12-31;1;PADTEC HOLDING S\.A\.;1\d{5};.*\n/gm,
    '',
  )
  const padtec = na(deUmTexto(semOsPrimeiros), 'PADTEC')
  assert.equal(padtec.escala, 'indefinida')
  for (const quanto of ['receita', 'lucro', 'patrimonio', 'ativoTotal']) {
    assert.equal(padtec[quanto], null, quanto)
  }
  // What was declared is on the row, struck out for the same reason.
  assert.deepEqual(padtec.receitaRiscada, { ingenuo: 291_854, motivo: 'escala-indefinida' })
  const { ingenuo, ...crescimento } = padtec.indicadores.crescimentoDeReceita
  assert.deepEqual(crescimento, { valor: null, motivo: 'escala-indefinida' })
  quase(ingenuo, Number(((291_854 / 368_687_000) ** (1 / 2) - 1).toFixed(4)))
  quase(padtec.indicadores.retornoSobrePatrimonio.valor, 0.0516)
})

test('a currency or a scale nobody has seen stops the collection', () => {
  assert.throws(
    () => deUmTexto(comTroca(['MRS LOGISTICA S.A.;REAL;MIL', 'MRS LOGISTICA S.A.;REAL;MILHAO'])),
    /MRS LOGISTICA.*MILHAO/,
  )
  assert.throws(
    () => deUmTexto(comTroca(['MRS LOGISTICA S.A.;REAL;MIL', 'MRS LOGISTICA S.A.;DOLAR;MIL'])),
    /MRS LOGISTICA.*DOLAR/,
  )
})

// ── 5. the ratios that must not exist ─────────────────────────────────────

test('negative equity has no return and no leverage, whatever the sign of the profit', () => {
  const braskem = cia('BRASKEM')
  assert.ok(braskem.patrimonio < 0 && braskem.lucro < 0)
  for (const [nome, daFormula] of [
    ['retornoSobrePatrimonio', 0.6642],
    ['alavancagem', -5.9618],
  ]) {
    const { ingenuo, ...celula } = braskem.indicadores[nome]
    assert.deepEqual(celula, { valor: null, motivo: 'patrimonio-negativo' })
    quase(ingenuo, daFormula)
  }
  assert.ok(braskem.indicadores.margemLiquida.valor < 0) // the loss is still there
})

test('zero equity, revenue or current liabilities: each one says which', () => {
  const semPatrimonio = deUmTexto(
    AMOSTRA.replace(/(BRASKEM S\.A\.;REAL;MIL;2025-12-31;2\.03;[^;]+);-\d+/, '$1;0'),
  )
  assert.equal(
    na(semPatrimonio, 'BRASKEM').indicadores.retornoSobrePatrimonio.motivo,
    'patrimonio-zero',
  )
  assert.equal(cia('BB SEGURIDADE').indicadores.margemLiquida.motivo, 'receita-zero')
  assert.equal(cia('PROMPT').indicadores.liquidezCorrente.motivo, 'sem-passivo-circulante')
})

test('negative revenue has no margin', () => {
  const fica = cia('FICA')
  assert.equal(fica.receita, -29_000)
  // A loss over a negative revenue: the margins were 28,534% and 19,059%.
  for (const [nome, daFormula] of [
    ['margemLiquida', 285.34],
    ['margemOperacional', 190.59],
  ]) {
    const { ingenuo, ...celula } = fica.indicadores[nome]
    assert.deepEqual(celula, { valor: null, motivo: 'receita-negativa' })
    quase(ingenuo, daFormula, 2)
  }
})

test('a margin above 100% stays, with a mark', () => {
  const nexpe = cia('NEXPE')
  assert.equal(nexpe.indicadores.margemLiquida.alerta, 'maior-que-a-receita')
  quase(nexpe.indicadores.margemLiquida.valor, 163.2, 1)
  // A loss bigger than the revenue is the same case, with the other sign.
  const prejuizo = deUmTexto(
    AMOSTRA.replace(/(TIM S\.A\.;REAL;MIL;2025-12-31;3\.11;[^;]+);4311984/, '$1;-30000000'),
  )
  assert.equal(na(prejuizo, 'TIM').indicadores.margemLiquida.alerta, 'maior-que-a-receita')
  assert.ok(!('alerta' in cia('TIM').indicadores.margemLiquida))
})

// ── the number that was thrown away, and the two marks ────────────────────

/** Every cell of a company with a number the plain formula gives and the table does not. */
const riscados = (e) =>
  Object.entries({ receita: { valor: e.receita, ...e.receitaRiscada }, ...e.indicadores })
    .filter(([, celula]) => 'ingenuo' in celula)
    .map(([nome]) => nome)

test('a company with nothing wrong has nothing struck out', () => {
  for (const nome of ['PETROLEO BRASILEIRO', 'VIBRA', 'TIM', 'JBS N.V.', 'CIA SIDERURGICA']) {
    assert.deepEqual(riscados(cia(nome)), [], nome)
  }
})

test('the wrong scale is struck out next to the right one', () => {
  const padtec = cia('PADTEC')
  assert.deepEqual(padtec.receitaRiscada, { ingenuo: 291_854, correcao: 'escala' })
  assert.equal(padtec.receita, 291_854_000)
  const { valor, ingenuo, correcao } = padtec.indicadores.crescimentoDeReceita
  assert.equal(correcao, 'escala')
  quase(ingenuo, Number(((291_854 / 343_740_000) ** (1 / 4) - 1).toFixed(4))) // -82.9%
  assert.ok(valor > -0.05)
  assert.deepEqual(riscados(padtec), ['receita', 'crescimentoDeReceita'])
})

test('a rate across two different measures is struck out next to the one that is not', () => {
  const { valor, ingenuo, correcao } = cia('IRB').indicadores.crescimentoDeReceita
  assert.equal(correcao, 'outra-medida')
  quase(ingenuo, -0.1013)
  quase(valor, -0.0517)
})

test('with no number from the formula there is nothing to strike out', () => {
  // BB Seguridade: a profit over a revenue of zero. The formula gives no number at all.
  const { margemLiquida } = cia('BB SEGURIDADE').indicadores
  assert.deepEqual(margemLiquida, { valor: null, motivo: 'receita-zero' })
  // A revenue that ended in zero did fall 100%: no base for a rate, and no lie either.
  const acabou = deUmTexto(
    AMOSTRA.replace(/(PADTEC HOLDING S\.A\.;REAL;UNIDADE;2025-12-31;3\.01;[^;]+);291854/, '$1;0'),
  )
  assert.deepEqual(na(acabou, 'PADTEC').indicadores.crescimentoDeReceita, {
    valor: null,
    motivo: 'receita-sem-base',
  })
  // The same account with two values: there is no single sum to do.
  const linha = /^.*BRASKEM S\.A\.;REAL;MIL;2025-12-31;2\.03;.*$/m.exec(AMOSTRA)[0]
  const emConflito = deUmTexto(comTroca([linha, `${linha}\n${linha.replace(/-\d+$/, '1')}`]))
  assert.deepEqual(na(emConflito, 'BRASKEM').indicadores.retornoSobrePatrimonio, {
    valor: null,
    motivo: 'linhas-em-conflito',
  })
})

test('a profit above the operating result is marked, and stays', () => {
  const { margemLiquida, margemOperacional } = cia('GRUPO MULTILASER').indicadores
  assert.ok(margemLiquida.valor > margemOperacional.valor)
  assert.equal(margemLiquida.ressalva, 'alem-da-operacao')
  assert.ok(!('ressalva' in cia('PETROLEO BRASILEIRO').indicadores.margemLiquida))
  // A loss smaller than the operating loss is not a profit from somewhere else.
  const prejuizos = deUmTexto(
    AMOSTRA.replace(/(TIM S\.A\.;REAL;MIL;2025-12-31;3\.05;[^;]+);6344032/, '$1;-9').replace(
      /(TIM S\.A\.;REAL;MIL;2025-12-31;3\.11;[^;]+);4311984/,
      '$1;-5',
    ),
  )
  assert.equal(na(prejuizos, 'TIM').lucro, -5000)
  assert.ok(!('ressalva' in na(prejuizos, 'TIM').indicadores.margemLiquida))
  // One mark on a number, and the one that takes it out of the ranking is the stronger.
  const nexpe = deUmTexto(
    AMOSTRA.replace(/(NEXPE[^;]+;REAL;MIL;2025-12-31;3\.05;[^;]+);\d+/, '$1;1'),
  )
  const { alerta, ressalva } = na(nexpe, 'NEXPE').indicadores.margemLiquida
  assert.deepEqual([alerta, ressalva], ['maior-que-a-receita', undefined])
})

test('a high return over a small equity is marked, and stays', () => {
  const comgas = cia('CIA GAS DE SAO PAULO').indicadores
  quase(comgas.retornoSobrePatrimonio.valor, 1.0728)
  quase(comgas.alavancagem.valor, 9.369)
  assert.equal(comgas.retornoSobrePatrimonio.ressalva, 'patrimonio-pequeno')
  // Vibra: 9.5% with little debt. Assaí: 7.6 times the equity, and a return of 8.9%.
  for (const nome of ['VIBRA', 'SENDAS']) {
    assert.ok(!('ressalva' in cia(nome).indicadores.retornoSobrePatrimonio), nome)
  }
  // Petrobras: 26.5% owing 1.9 times the equity.
  assert.ok(!('ressalva' in cia('PETROLEO BRASILEIRO').indicadores.retornoSobrePatrimonio))
})

// ── 6. the fiscal year ────────────────────────────────────────────────────

test('the newest statement counts, even when the year on it is not everybody\u2019s', () => {
  const raizen = cia('RAÍZEN')
  assert.equal(raizen.exercicio, '2026-03-31')
  assert.equal(raizen.receita, 225_849_347_000) // March 2025 said 255,268,454
  assert.equal(cia('PETROLEO BRASILEIRO').exercicio, '2025-12-31')
  assert.equal(CONJUNTO.exercicio, '2025-12-31')
})

test('the growth rate says the two dates it was measured between, five years at most', () => {
  const { valor, de, ate } = cia('RAÍZEN').indicadores.crescimentoDeReceita
  assert.deepEqual([de, ate], ['2022-03-31', '2026-03-31'])
  quase(valor, Number(((225_849_347 / 191_269_874) ** (1 / 4) - 1).toFixed(4)))
})

test('two statements in one calendar year are one year, the last to close', () => {
  // Tenda filed 2023 twice: up to March and up to December. Counting both leaves
  // 2021 out of the five.
  const { valor, de } = cia('CONSTRUTORA TENDA').indicadores.crescimentoDeReceita
  assert.equal(de, '2021-12-31')
  quase(valor, Number(((4_173_389 / 2_539_954) ** (1 / 4) - 1).toFixed(4)))
})

test('the growth rate does not cross a change of what is being measured', () => {
  // IRB's 3.01 is "Receitas das Operações" until 2022 and insurance revenue from
  // 2023 on. The five years gave -10.1% a year.
  const { valor, de } = cia('IRB').indicadores.crescimentoDeReceita
  assert.equal(de, '2023-12-31')
  quase(valor, Number(((5_211_349 / 5_794_710) ** (1 / 2) - 1).toFixed(4)))
})

test('one year is not a series, and from zero there is no rate', () => {
  assert.equal(cia('CIA SIDERURGICA').indicadores.crescimentoDeReceita.motivo, 'serie-curta')
  const doZero = deUmTexto(comTroca(['Serviços;18058027', 'Serviços;0']))
  assert.equal(na(doZero, 'TIM').indicadores.crescimentoDeReceita.motivo, 'receita-sem-base')
})

test('the base year is the newest COMPLETE one: January does not empty the table', async () => {
  const de = (cias) => async (ano) => cias[ano] ?? 0
  // Counted at the CVM on 2026-12-24.
  const hoje = { 2023: 732, 2024: 709, 2025: 675, 2026: 9 }
  assert.equal(await anoCompleto(2026, de(hoje)), 2025)
  // The first days of 2027: no file for 2027, and the one for 2026 still has nine.
  assert.equal(await anoCompleto(2027, de(hoje)), 2025)
  // April: the statements of 2026 are in.
  assert.equal(await anoCompleto(2027, de({ ...hoje, 2026: 660, 2027: 3 })), 2026)
  await assert.rejects(anoCompleto(2026, de({})), /nenhum arquivo completo/)
})

// ── 7. the trading code ───────────────────────────────────────────────────

test('the exchange itself is in the table, with a digit in its code', () => {
  assert.deepEqual(cia('B3 S.A.').tickers, ['B3SA3'])
})

test('who typed something else where the code goes is in the table with what was typed', () => {
  const csn = cia('CIA SIDERURGICA')
  assert.deepEqual(csn.tickers, [])
  assert.equal(csn.codigoDeclarado, '4030')
  assert.equal(cia('JBS N.V.').codigoDeclarado, '') // left the field blank
  assert.equal(cia('TIM').codigoDeclarado, null)
})

test('a subscription warrant is not the company', () => {
  assert.deepEqual(cia('VIVER').tickers, ['VIVR3']) // VIVR11 is the warrant
})

test('a code outside the exchange counts only if the form says where it trades', () => {
  // Multilaser left the market blank and filled the segment, Novo Mercado.
  assert.deepEqual(cia('GRUPO MULTILASER').tickers, ['MLAS3'])
  assert.equal(cia('GRUPO MULTILASER').mercado, null)
  // MRS says organised over-the-counter, and the table repeats it.
  assert.deepEqual(cia('MRS').tickers, ['MRSA3', 'MRSA5', 'MRSA6'])
  assert.equal(cia('MRS').mercado, 'Balcão Organizado')
  // Schlosser left both blank, and its "SC303" has the shape of a code.
  assert.equal(deFora('CIA INDUSTRIAL SCHLOSSER').motivo, 'sem-acao-em-bolsa')
})

test('a code with an end of trading is not shown as current', () => {
  const brf = cia('BRF')
  assert.deepEqual(brf.tickers, [])
  assert.deepEqual(brf.encerrados, [{ codigo: 'BRFS3', em: '2025-09-22' }])
  const copel = cia('CIA PARANAENSE')
  assert.deepEqual(copel.tickers, ['CPLE3'])
  assert.deepEqual(copel.encerrados, [
    { codigo: 'CPLE5', em: '2025-12-19' },
    { codigo: 'CPLE6', em: '2025-11-10' },
  ])
})

test('an end of trading that the form itself contradicts does not end the code', () => {
  // PDTC3 changed segment: one row closed in 2021, another open.
  assert.deepEqual(cia('PADTEC').tickers, ['PDTC3'])
  assert.deepEqual(cia('PADTEC').encerrados, [])
  // CEAB3 "ended" on the day it started.
  assert.deepEqual(cia('C&A').tickers, ['CEAB3'])
  assert.deepEqual(cia('C&A').fimIgnorado, [])
  // RAIZ4 "ended" in 2021 and is still listed. The date goes along, on display.
  assert.deepEqual(cia('RAÍZEN').tickers, ['RAIZ4'])
  assert.deepEqual(cia('RAÍZEN').fimIgnorado, [{ codigo: 'RAIZ4', em: '2021-09-10' }])
})

test('a code replaced by another before the fiscal year is not shown as current', () => {
  // FIEI3 ended on 2020-03-03, with the listing open like RAIZ4's, and CRDE3 began on
  // the next day.
  assert.deepEqual(cia('FICA').tickers, ['CRDE3'])
  assert.deepEqual(cia('FICA').fimIgnorado, [])
  assert.deepEqual(cia('FICA').encerrados, [])
})

test('shares that left the exchange before the fiscal year are a reason to be out', () => {
  // Mendes Júnior also has the same codes open over the counter. What ended is the
  // trading on the exchange.
  const { motivo, detalhe } = deFora('MENDES JUNIOR')
  assert.deepEqual([motivo, detalhe], ['negociacao-encerrada', '2020-01-11'])
})

test('a cancelled registration has its date, and an old one does not count', () => {
  assert.equal(cia('T4F').registroCanceladoEm, '2026-09-01') // it had another, from 2009
  assert.equal(cia('VIBRA').registroCanceladoEm, null) // cancelled in 2003, registered again
})

test('with no registration form nobody can say whether the share trades', () => {
  assert.equal(deFora('GOL').motivo, 'sem-ficha-cadastral')
})

test('the newest form counts: the last year, and in it the highest version', () => {
  const cabecalho = AMOSTRA.match(/^CNPJ_Companhia;.*$/m)[0]
  const ficha = (ano, versao, codigo) =>
    `\n\n## fca_cia_aberta_${ano}.csv\nCNPJ_CIA;DT_REFER;VERSAO;DENOM_CIA\n` +
    `33.000.167/0001-01;${ano}-01-01;1;PETROBRAS\n33.000.167/0001-01;${ano}-01-01;${versao};PETROBRAS\n\n` +
    `## fca_cia_aberta_valor_mobiliario_${ano}.csv\n${cabecalho}\n` +
    `33.000.167/0001-01;1;Ações Ordinárias;VELH3;Bolsa;1977-07-20;;Básico;1977-07-20;\n` +
    `33.000.167/0001-01;${versao};Ações Ordinárias;${codigo};Bolsa;1977-07-20;;Básico;1977-07-20;\n`
  const zip = arquivos(AMOSTRA + ficha(2027, 2, 'NOVO3') + ficha(2025, 3, 'MAIS3'))
  const { empresas } = derivar({
    dfp: new Map([[2025, zip]]),
    fca: new Map([
      [2027, zip],
      [2025, zip],
      [2026, zip],
    ]),
    cadastro: zip.ler('cad_cia_aberta.csv'),
    ano: 2025,
  })
  assert.deepEqual(na({ empresas }, 'PETROLEO').tickers, ['NOVO3'])
  // Whoever has not filed the new one yet keeps the form of the year before.
  assert.deepEqual(na({ empresas }, 'SENDAS').tickers, ['ASAI3'])
})

// ── the receipt ───────────────────────────────────────────────────────────

const recibo = (nome, conjunto = CONJUNTO) => conjunto.recibos[na(conjunto, nome).cnpj]

test('the receipt has the lines as they were filed, and the filing they came in', () => {
  const { linhas, entregas } = recibo('PETROLEO BRASILEIRO')
  // The digits of the file, in the thousands it declares, and not the reais of the table.
  assert.deepEqual(linhas.lucro, {
    conta: '3.11',
    rotulo: 'Lucro/Prejuízo Consolidado do Período',
    valor: 110_605_000,
  })
  assert.deepEqual(linhas.patrimonio, {
    conta: '2.03',
    rotulo: 'Patrimônio Líquido Consolidado',
    valor: 417_587_000,
  })
  const { documento, versao, recebidaEm, refer, escala, vezes } = entregas.at(-1)
  assert.deepEqual(
    [documento, versao, recebidaEm, refer, escala, vezes],
    [155_122, 1, '2026-03-05', '2025-12-31', 'MIL', 1000],
  )
  // The other end of the growth rate came in another filing, with its own number.
  assert.equal(entregas[0].documento, 112_007)
  assert.equal(entregas[0].receita, 452_668_000)
})

test('the profit of an insurer is cited by the code where it is, 3.13', () => {
  const { linhas } = recibo('IRB')
  assert.equal(linhas.lucro.conta, '3.13')
  // The cell is empty, and the receipt shows what sits in the place of the number.
  assert.deepEqual(linhas.operacional, {
    conta: '3.05',
    rotulo: 'Outras Receitas e Despesas Operacionais',
    valor: 10_788,
    outra: true,
  })
})

test('the receipt says what was declared and what it was read as', () => {
  const { entregas } = recibo('PADTEC')
  assert.deepEqual(
    entregas.map((e) => [e.escala, e.vezes]),
    [
      ['MIL', 1000],
      ['MIL', 1000],
      ['MIL', 1000],
      ['UNIDADE', 1000],
      ['UNIDADE', 1000],
    ],
  )
  // Whoever really changed the scale is multiplied by what it declared in each year.
  assert.deepEqual(
    new Set(recibo('PROMPT').entregas.map((e) => `${e.escala} ${e.vezes}`)),
    new Set(['UNIDADE 1', 'MIL 1000']),
  )
})

test('the filing cited is the one the numbers came from: the highest version, the last to arrive', () => {
  const inter = (texto) =>
    entregasDoAno(2021, arquivos(texto)).find((e) => e.cnpj === '42.737.954/0001-21')
  assert.deepEqual([inter(AMOSTRA).versao, inter(AMOSTRA).documento], [2, 113_864])
  // Without version 2 there are two of version 1, received on April 20 and 26.
  const semA2 = AMOSTRA.replace(
    /^42\.737\.954\/0001-21;2021-12-31;2;INTER & CO, INC\.;\d{6};.*\n/m,
    '',
  )
  const [a, b] = semA2.match(/^42\.737\.954\/0001-21;2021-12-31;1;INTER & CO, INC\.;\d{6};.*\n/gm)
  for (const texto of [semA2, semA2.replace(a + b, b + a)]) {
    assert.deepEqual([inter(texto).documento, inter(texto).recebidaEm], [113_966, '2022-04-26'])
  }
})

test('an account filed with two values keeps both for the receipt', () => {
  const linha = /^.*PETROLEO BRASILEIRO.*;REAL;MIL;2025-12-31;2\.03;.*;417587000$/m.exec(AMOSTRA)[0]
  const conjunto = deUmTexto(comTroca([linha, `${linha}\n${linha.replace('417587000', '7')}`]))
  const { valor, outroValor } = recibo('PETROLEO BRASILEIRO', conjunto).linhas.patrimonio
  assert.deepEqual([valor, outroValor], [417_587_000, 7])
})

test('a filing that moved, or that mixes scales, stops the collection', () => {
  assert.throws(
    () => deUmTexto(comTroca(['aspx?CodigoInstituicao=1', 'aspx?CodigoInstituicao=2'])),
    /mudou de endereço/,
  )
  assert.throws(
    () =>
      deUmTexto(
        comTroca([
          'MRS LOGISTICA S.A.;REAL;MIL;2025-12-31;2.03',
          'MRS LOGISTICA S.A.;REAL;UNIDADE;2025-12-31;2.03',
        ]),
      ),
    /MRS LOGISTICA.*MIL e UNIDADE na mesma entrega/,
  )
})

// ── nobody disappears ─────────────────────────────────────────────────────

test('everybody in the index comes out on one side, once, and the totals add up', () => {
  // Counted here straight from the text of the index, without the code under test.
  const indice = (ano) =>
    [
      ...AMOSTRA.split(`## dfp_cia_aberta_${ano}.csv\n`)[1]
        .split('\n\n')[0]
        .matchAll(/^\d[^;]+/gm),
    ].map(([cnpj]) => cnpj)
  const entregaram = [...new Set([...indice(2025), ...indice(2026)])].sort()
  const publicadas = CONJUNTO.empresas.map((e) => e.cnpj)
  const fora = CONJUNTO.foraDoConjunto.map((e) => e.cnpj)
  assert.deepEqual([...publicadas, ...fora].sort(), entregaram)
  assert.equal(CONJUNTO.entregues, entregaram.length)
  for (const e of CONJUNTO.foraDoConjunto) assert.ok(e.motivo, `${e.nome} is out with no reason`)
  // Inter & Co is in the sample only with 2021: it is not a filer of now.
  assert.ok(!entregaram.includes('42.737.954/0001-21'))
})

test('who is in the index and on no side, or on both, stops the collection', () => {
  const [primeira, segunda, ...resto] = CONJUNTO.empresas
  const indice = [...CONJUNTO.empresas, ...CONJUNTO.foraDoConjunto].map((e) => e.cnpj)
  assert.deepEqual(foraDaConta(indice, CONJUNTO), [])
  const { foraDoConjunto } = CONJUNTO
  assert.deepEqual(foraDaConta(indice, { empresas: [segunda, ...resto], foraDoConjunto }), [
    primeira.cnpj,
  ])
  const nosDois = [...foraDoConjunto, segunda]
  assert.deepEqual(foraDaConta(indice, { ...CONJUNTO, foraDoConjunto: nosDois }), [segunda.cnpj])
  // And whoever is on a side without being in the index was invented.
  assert.deepEqual(foraDaConta(indice.slice(1), CONJUNTO), [primeira.cnpj])
})

test('the biggest revenue comes first, and who has none comes last', () => {
  const receitas = CONJUNTO.empresas.map((e) => e.receita)
  assert.deepEqual(
    receitas,
    [...receitas].sort((a, b) => b - a),
  )
  assert.ok(CONJUNTO.empresas[0].nome.startsWith('PETROLEO'))
})

// ── reading and writing ───────────────────────────────────────────────────

test('the CSV is latin-1, and a row with a field too many is an error', () => {
  const csv = (texto) => Buffer.from(texto, 'latin1')
  assert.deepEqual(lerCsv(csv('NOME;VALOR\r\nRAÍZEN "S.A.";1\r\n')), [
    { NOME: 'RAÍZEN "S.A."', VALOR: '1' },
  ])
  assert.throws(() => lerCsv(csv('NOME;VALOR\nA;B;1')), /linha 2 tem 3 campos/)
})

test('what is written reads back the same, one line for each thing with nothing inside', () => {
  const texto = escrever({ a: [{ b: 1, c: null }], d: [], e: { f: ['g', 'h'] }, i: 'ç "' })
  assert.deepEqual(JSON.parse(texto), {
    a: [{ b: 1, c: null }],
    d: [],
    e: { f: ['g', 'h'] },
    i: 'ç "',
  })
  assert.equal(
    texto,
    '{\n  "a": [\n    { "b": 1, "c": null }\n  ],\n  "d": [],\n  "e": {\n    "f": ["g", "h"]\n  },\n  "i": "ç \\""\n}\n',
  )
})
