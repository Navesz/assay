// WHAT THE WEEKLY PULL REQUEST SAYS, with a table and one thing changed in it at a time.
// Whoever accepts it reads this text, and not three hundred lines of JSON: a change the text
// leaves out is a change nobody decided.
//
// The table is the one of the sample. With the published one, the values written here would
// be of last week in the very pull request this is about.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { AMOSTRA, deUmTexto } from './amostra.mjs'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const ler = (...rel) => readFileSync(join(RAIZ, ...rel), 'utf8')
const { coletaDe, corpoDe, diferenca, nadaMudou, tituloDe } = await import(
  pathToFileURL(join(RAIZ, 'ferramental', 'diferenca.mjs')).href
)

const { empresas, foraDoConjunto, recibos } = deUmTexto(AMOSTRA)
const HOJE = { coletadoEm: '2026-12-24', empresas, foraDoConjunto, recibos }

/** Today's collection with something changed in a copy of it. */
function com(mudar) {
  const copia = structuredClone(HOJE)
  mudar(copia)
  return copia
}
const a = (coleta, codigo) => coleta.empresas.find((e) => e.tickers.includes(codigo))
const contar = (antes, depois) => {
  const mudou = diferenca(antes, depois)
  return { mudou, titulo: tituloDe(mudou), corpo: corpoDe(mudou, { antes, depois }) }
}
/** Which of the lists has something, and how much. */
const cheias = (mudou) =>
  Object.fromEntries(
    Object.entries(mudou)
      .filter(([, lista]) => lista.length)
      .map(([nome, lista]) => [nome, lista.length]),
  )

test('the same data on another day is nothing to propose', () => {
  assert.ok(nadaMudou(diferenca(HOJE, HOJE)))
  assert.ok(
    nadaMudou(
      diferenca(
        HOJE,
        com((c) => (c.coletadoEm = '2099-01-01')),
      ),
    ),
  )
})

test('one value that changed: the company, the old value and the new one', () => {
  const depois = com((c) => {
    const petrobras = a(c, 'PETR4')
    petrobras.lucro = 98_765_000_000
    petrobras.indicadores.margemLiquida.valor = 0.1985
  })
  const { mudou, titulo, corpo } = contar(HOJE, depois)
  assert.deepEqual(cheias(mudou), { refeitas: 1 })
  assert.equal(titulo, 'dados da CVM: 1 com número diferente')
  const linha = corpo.split('\n').find((l) => l.includes('| lucro |'))
  assert.equal(
    linha,
    '| **PETROLEO BRASILEIRO S.A. PETROBRAS** PETR3 PETR4 | lucro | R$ 110.605.000 mil | R$ 98.765.000 mil |',
  )
  assert.ok(corpo.includes('| margem líquida | 22,2% | 19,9% |'))
})

test('a change smaller than what the table prints still shows two different values', () => {
  const depois = com((c) => (a(c, 'VBBR3').indicadores.margemLiquida.valor += 1e-5))
  const { corpo } = contar(HOJE, depois)
  const [, , , de, para] = corpo
    .split('\n')
    .find((l) => l.includes('| margem líquida |'))
    .split('|')
    .map((t) => t.trim())
  assert.notEqual(de, para)
  assert.match(para, /%$/)
})

test('a number that is refused, or that gets a mark, is told with the reason', () => {
  const depois = com((c) => {
    const { indicadores } = a(c, 'VBBR3')
    indicadores.retornoSobrePatrimonio = {
      valor: null,
      motivo: 'patrimonio-negativo',
      ingenuo: 0.5,
    }
    indicadores.margemLiquida.ressalva = 'alem-da-operacao'
  })
  const { corpo } = contar(HOJE, depois)
  assert.match(corpo, /\| retorno sobre o patrimônio \| [\d,]+% \| PL negativo \|/)
  assert.match(corpo, /\| margem líquida \| 1,0% \| 1,0% \(alem-da-operacao\) \|/)
})

test('who came in, who left and who changed its name are told apart, with the reason', () => {
  const antes = com((c) => {
    const [vibra] = c.empresas.splice(c.empresas.indexOf(a(c, 'VBBR3')), 1)
    c.foraDoConjunto.push({ ...vibra, motivo: 'sem-ficha-cadastral', detalhe: null })
    a(c, 'TIMS3').nome = 'TIM ANTIGA S.A.'
  })
  const depois = com((c) => {
    const [assai] = c.empresas.splice(c.empresas.indexOf(a(c, 'ASAI3')), 1)
    c.foraDoConjunto.push({ ...assai, motivo: 'negociacao-encerrada', detalhe: '2026-01-01' })
  })
  const { mudou, titulo, corpo } = contar(antes, depois)
  assert.deepEqual(cheias(mudou), { entraram: 1, sairam: 1, renomeadas: 1 })
  assert.equal(titulo, 'dados da CVM: 1 entrou, 1 saiu, 1 mudou de nome')
  assert.match(
    corpo,
    /VIBRA ENERGIA S\/A\*\* VBBR3, .*Antes: de fora, sem ficha cadastral no ano\./,
  )
  assert.match(
    corpo,
    /SENDAS DISTRIBUIDORA S\.A\.\*\* ASAI3\. Agora: saíram da bolsa antes do exercício\./,
  )
  assert.match(corpo, /\*\*TIM ANTIGA S\.A\.\*\* → \*\*TIM S\.A\.\*\*/)
})

test('a new fiscal year is not a restatement', () => {
  const depois = com((c) => {
    const petrobras = a(c, 'PETR4')
    petrobras.exercicio = '2026-12-31'
    petrobras.receita = 500_000_000_000
    a(c, 'VBBR3').lucro = 1_000
  })
  const { mudou, corpo } = contar(HOJE, depois)
  assert.deepEqual(cheias(mudou), { refeitas: 1, exercicioNovo: 1 })
  assert.match(
    corpo,
    /PETROBRAS.*\| 31\/12\/2025 → 31\/12\/2026 \| R\$ 497\.549\.000 mil → R\$ 500/,
  )
  // The one to look at comes first.
  assert.ok(corpo.indexOf('VIBRA') < corpo.indexOf('PETROBRAS'))
})

test('the same numbers in another document is said, because the receipts cite it', () => {
  const depois = com((c) => {
    const ultima = c.recibos[a(c, 'PETR4').cnpj].entregas.at(-1)
    Object.assign(ultima, { documento: 999_999, versao: 2, recebidaEm: '2026-12-20' })
  })
  const { mudou, corpo } = contar(HOJE, depois)
  assert.deepEqual(cheias(mudou), { reentregues: 1 })
  assert.match(corpo, /documento \d+ \(versão 1\) → 999999 \(versão 2\), recebido em 20\/12\/2026/)
})

test('a change only among the ones left out is told too', () => {
  const primeira = HOJE.foraDoConjunto.find((e) => e.motivo === 'sem-acao-em-bolsa')
  const depois = com((c) => {
    c.foraDoConjunto.find((e) => e.cnpj === primeira.cnpj).motivo = 'plano-de-banco'
    c.foraDoConjunto.pop()
  })
  const { mudou, corpo } = contar(HOJE, depois)
  assert.deepEqual(cheias(mudou), { deFora: 2 })
  assert.ok(corpo.includes(primeira.nome.split(' ')[0]))
  assert.match(corpo, /→ sem entrega\./)
})

test('whatever the collector would write, the pull request tells', () => {
  // A company that is out, for the same reason, with another year on its statement. The
  // collector writes the file, and saying "nothing changed" would leave it there for good.
  const ano = com((c) => (c.foraDoConjunto[0].exercicio = '2027-12-31'))
  const { mudou, titulo, corpo } = contar(HOJE, ano)
  assert.deepEqual(cheias(mudou), { cadastroDeFora: 1 })
  assert.equal(titulo, 'dados da CVM: 1 mudança entre as de fora')
  assert.match(corpo, /exercicio \d{4}-\d\d-\d\d → 2027-12-31/)

  // And the rest of what is in the three files: a change in any field is a change here.
  for (const [onde, mudar] of [
    ['a field of a company', (c) => (c.empresas[0].mercado = 'Balcão Organizado')],
    [
      'the filed revenue',
      (c) => (c.empresas[0].receitaRiscada = { ingenuo: 1, correcao: 'escala' }),
    ],
    ['a line of a receipt', (c) => (c.recibos[c.empresas[0].cnpj].linhas.lucro.rotulo = 'Outro')],
    ['the name of who is out', (c) => (c.foraDoConjunto[1].nome = 'OUTRO NOME S.A.')],
    ['the detail of who is out', (c) => (c.foraDoConjunto[2].detalhe = 'outro')],
  ]) {
    assert.ok(!nadaMudou(diferenca(HOJE, com(mudar))), onde)
  }
})

test('the pull request says when the headline of the page changes, or stops holding', () => {
  const semB100 = com((c) => c.empresas.splice(c.empresas.indexOf(a(c, 'B1003')), 1))
  assert.match(contar(HOJE, semB100).corpo, /A manchete da página muda:.*RAÍZEN/)
  const ninguem = com((c) => {
    c.empresas = c.empresas.filter((e) => !(e.patrimonio < 0))
  })
  assert.match(contar(HOJE, ninguem).corpo, /A manchete da página sai:/)
  const outra = com((c) => (a(c, 'VBBR3').lucro += 1000))
  assert.ok(!contar(HOJE, outra).corpo.includes('manchete'))
})

test('a name typed at the CVM is text in the pull request, and not a command to GitHub', () => {
  const depois = com((c) => {
    a(c, 'VBBR3').nome = 'VIBRA @Navesz | <img src=x> [a](http://b) #1 `c`'
  })
  const { corpo } = contar(HOJE, depois)
  const linha = corpo.split('\n').find((l) => l.includes('→'))
  assert.ok(!/[@|<>`#](?!\d+;)|\]\(/.test(linha), linha)
  assert.ok(linha.includes('&#64;Navesz'))
  // Nor a second output of the step, which would be read as if this file had written it.
  assert.ok(!tituloDe(diferenca(HOJE, depois)).includes('\n'))
})

test('the month everybody files still fits in a pull request', () => {
  // Its size is the point, so here it is the table that is published.
  const publicada = coletaDe((nome) => ler('conteudo', nome))
  const todas = structuredClone(publicada)
  for (const e of todas.empresas) {
    e.receita = (e.receita ?? 0) + 1000
    for (const i of Object.values(e.indicadores)) if (i.valor !== null) i.valor += 0.5
  }
  const { mudou, corpo, titulo } = contar(publicada, todas)
  assert.equal(mudou.refeitas.length, publicada.empresas.length)
  assert.ok(corpo.length > 40_000 && corpo.length < 65_536, `${corpo.length} characters`)
  assert.match(corpo, /E mais \d+ linhas, que estão no diff\./)
  assert.ok(titulo.length < 256)
  // Cut to almost nothing, the other sections are still announced.
  const semUma = { ...publicada, empresas: todas.empresas.slice(1) }
  const curto = corpoDe(diferenca(publicada, semUma), { antes: publicada, depois: semUma }, 900)
  assert.match(curto, /## Saíram da tabela \(1\)/)
})

test('the page and the workflow agree on the day and on the address', () => {
  const fluxo = ler('.github', 'workflows', 'atualizar.yml')
  // The fifth field is the day of the week, and 1 is Monday.
  assert.match(fluxo, /cron: '\d+ \d+ \* \* 1'/)
  for (const [arquivo, dia] of [
    ['conteudo/indicadores.json', 'segunda-feira'],
    ['conteudo/en/indicadores.json', 'Monday'],
  ]) {
    const { conferencia } = JSON.parse(ler(arquivo)).procedencia
    assert.ok(conferencia.texto.includes(dia), arquivo)
    assert.match(conferencia.url, /\/actions\/workflows\/atualizar\.yml$/)
  }
  // Nothing but the token of the run, and it proposes: main is never written.
  assert.deepEqual([...fluxo.matchAll(/secrets\.\w+/g)], [])
  assert.ok(!/git push[^\n]*\b(?:main|--force|-f)\b/.test(fluxo))
  // The checks of a branch that this token opened only run if somebody starts them.
  assert.match(fluxo, /gh workflow run verificar\.yml --ref "\$RAMO"/)
  assert.match(ler('.github', 'workflows', 'verificar.yml'), /^ {2}workflow_dispatch:/m)
})
