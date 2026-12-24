// FROM THE CVM'S ROWS TO THE DATASET, and nothing else: no network, no disk, no
// clock. Whoever has the bytes calls `derivar`. `coletar.mjs` is one caller, and
// `testes/derivar.test.mjs`, with rows copied from the real files, is the other.
//
// Every rule below exists because a number came out wrong without it. The company
// named next to each one is the filing where it was found, on the CVM files of
// 2026-12-20, and it is also the fixture of the test that holds the rule.
//
//   1. TWO YEARS IN ONE FILE. Each filing brings the year of the statement and the
//      year before. Petrobras, account 3.11 of 2025: 110,605,000 and 37,009,000.
//      What separates them is `DT_FIM_EXERC === DT_REFER`, and not the accented
//      word "ÚLTIMO".
//   2. AN ACCOUNT IS ITS LABEL, never only its code. In a bank 2.03 is "Provisões".
//      In an insurer 3.05 is "Outras Receitas e Despesas Operacionais" and the net
//      profit sits at 3.13. A label nobody has seen stops the collection.
//   3. THE CONSOLIDATED STATEMENT CAN BE MISSING, OR FILED FULL OF ZEROS. Assaí
//      files none and TIM files zeros; the real numbers are in the individual one.
//   4. THE SCALE IS TYPED TOO. Padtec went on writing thousands and declared units
//      from 2024 on, and on paper the company shrank a thousand times.
//   5. A RATIO OVER A NEGATIVE NUMBER LOOKS GOOD EXACTLY WHEN IT IS BAD. A loss
//      divided by negative equity gave Alliança the best return on equity of the
//      whole table: 543.9%.
//   6. THE FISCAL YEAR DOES NOT ALWAYS END IN DECEMBER. Raízen closes in March, and
//      its newest statement is in the file of the following year.
//   7. THE TRADING CODE IS TYPED BY THE COMPANY. CSN typed "4030".
//   8. WHO IS LATE HAS NOT GONE AWAY. Ambipar filed 2024, has not filed 2025, and is
//      still registered. Without this rule it was in no list at all.
//
// THE NUMBER A RULE THROWS AWAY IS KEPT, under `ingenuo`: what the plain formula gives
// over the same filed lines when nobody checks anything. The page shows it struck out,
// next to what stands in its place. It is never a value: `valor` is the only one.
//
// Next to the dataset comes the RECEIPT of each row: the lines as they were filed and
// the number of the filing they came in. The page shows it when somebody opens a
// number, and redoes the arithmetic from there. `testes/recibo.test.mjs` holds the two
// together.

// ── reading the CSV ───────────────────────────────────────────────────────

/**
 * The CVM's CSV: `;` between fields, latin-1, header on the first line, and no
 * quoting — a `"` inside a field is just a character.
 *
 * `aceita` sees the raw fields before the row becomes an object. Nine accounts
 * matter out of thousands, and six years of statements do not fit in memory as
 * objects.
 */
export function lerCsv(buffer, aceita = () => true) {
  const linhas = buffer.toString('latin1').split(/\r?\n/)
  const cabecalho = linhas[0].split(';')
  const coluna = Object.fromEntries(cabecalho.map((nome, i) => [nome, i]))
  const registros = []
  for (let i = 1; i < linhas.length; i++) {
    if (!linhas[i]) continue
    const campos = linhas[i].split(';')
    // A `;` inside a field would push every column after it one place to the
    // side, and a value read from the wrong column is still a number.
    if (campos.length !== cabecalho.length) {
      throw new Error(
        `CSV da CVM: a linha ${i + 1} tem ${campos.length} campos e o cabeçalho tem ${cabecalho.length}`,
      )
    }
    if (!aceita(campos, coluna)) continue
    registros.push(Object.fromEntries(cabecalho.map((nome, c) => [nome, campos[c]])))
  }
  return registros
}

// ── which account is which (rule 2) ───────────────────────────────────────

/**
 * Each quantity, the codes where it can sit, the labels that ARE it, and the
 * labels already seen under those codes that are something else.
 *
 * Two lists, and not one, because the two absences ask for opposite reactions. A
 * label in `outra` is a different chart of accounts, already understood: the
 * number is left out with its reason. A label in neither is news, and the
 * collection stops until somebody reads it.
 *
 * `lucro` has two codes because of the insurers: their 3.11 is only the continuing
 * operations, and the profit of the year is at 3.13.
 */
const CONTAS = {
  ativoTotal: { codigos: ['1'], e: ['Ativo Total'], outra: [] },
  ativoCirculante: {
    codigos: ['1.01'],
    e: ['Ativo Circulante'],
    outra: ['Caixa e Equivalentes de Caixa'],
  },
  passivoCirculante: {
    codigos: ['2.01'],
    e: ['Passivo Circulante'],
    outra: [
      'Passivos Financeiros Avaliados ao Valor Justo através do Resultado',
      'Passivos Financeiros ao Valor Justo através do Resultado',
    ],
  },
  passivoNaoCirculante: {
    codigos: ['2.02'],
    e: ['Passivo Não Circulante'],
    outra: [
      'Passivos Financeiros ao Custo Amortizado',
      'Passivo Exigível a Longo Prazo',
      'Outros Passivos Financeiros Designados ao Valor Justo através do Resultado',
    ],
  },
  patrimonio: {
    codigos: ['2.03'],
    e: ['Patrimônio Líquido', 'Patrimônio Líquido Consolidado'],
    outra: [
      'Provisões',
      'Resultados de Exercícios Futuros',
      'Passivos Financeiros ao Custo Amortizado',
    ],
  },
  receita: {
    codigos: ['3.01'],
    e: [
      'Receita de Venda de Bens e/ou Serviços',
      'Receitas das Atividades Seguradoras/Resseguradoras',
      'Receitas das Operações',
    ],
    outra: ['Receitas de Intermediação Financeira', 'Receitas da Intermediação Financeira'],
  },
  operacional: {
    codigos: ['3.05'],
    e: ['Resultado Antes do Resultado Financeiro e dos Tributos'],
    outra: [
      'Resultado antes dos Tributos sobre o Lucro',
      'Resultado Antes dos Tributos sobre o Lucro',
      'Resultado Operacional',
      'Outras Receitas e Despesas Operacionais',
    ],
  },
  lucro: {
    codigos: ['3.11', '3.13'],
    e: [
      'Lucro/Prejuízo do Período',
      'Lucro/Prejuízo Consolidado do Período',
      'Lucro ou Prejuízo Líquido do Período',
      'Lucro ou Prejuízo Líquido Consolidado do Período',
    ],
    outra: [
      'Resultado Líquido das Operações Continuadas',
      'Reversão dos Juros sobre Capital Próprio',
    ],
  },
}
const CODIGOS_USADOS = new Set(Object.values(CONTAS).flatMap((c) => c.codigos))

const ESCALAS = { MIL: 1000, UNIDADE: 1 }

const cheio = (valor) => ({ valor })
const vazio = (motivo) => ({ valor: null, motivo })

/** One quantity of one statement: `{ valor, rotulo }`, or `{ valor: null, motivo }`. */
export function quantia(demonstracao, nome, quem) {
  const { codigos, e, outra } = CONTAS[nome]
  let motivo = 'conta-ausente'
  for (const codigo of codigos) {
    const linha = demonstracao.exercicio.get(codigo)
    if (!linha) continue
    if (e.includes(linha.rotulo)) {
      if (linha.emConflito) return vazio('linhas-em-conflito')
      return { valor: linha.valor, rotulo: linha.rotulo }
    }
    if (!outra.includes(linha.rotulo)) {
      throw new Error(
        `${quem}: a conta ${codigo} veio com o rótulo "${linha.rotulo}", que a coleta nunca viu. ` +
          `Leia a demonstração e diga em CONTAS, em ferramental/derivar.mjs, se isso é ${nome}.`,
      )
    }
    motivo = 'conta-diferente'
  }
  return vazio(motivo)
}

/**
 * The line of the statement behind a quantity, AS IT WAS FILED: code, label and the
 * digits, before any scale. `null` when the statement does not have the account.
 *
 * Also for the line that was refused, marked with `outra`. The receipt of an empty cell
 * has to show what was there: in an insurer, 3.05 with the label that is not the
 * operating result.
 */
export function linhaDe(demonstracao, nome) {
  const { codigos, e } = CONTAS[nome]
  const linhas = codigos.flatMap((conta) => {
    const linha = demonstracao.exercicio.get(conta)
    return linha ? [{ conta, ...linha }] : []
  })
  const certa = linhas.find((l) => e.includes(l.rotulo))
  const usada = certa ?? linhas[0]
  if (!usada) return null
  const { conta, rotulo, entregue, emConflito } = usada
  return {
    conta,
    rotulo,
    valor: entregue,
    ...(!certa && { outra: true }),
    ...(emConflito && { outroValor: emConflito.entregue }),
  }
}

// ── from the files of one year to its filings ─────────────────────────────

const PECAS = ['DRE', 'BPA', 'BPP']
const demonstracaoVazia = () => ({ exercicio: new Map(), anterior: new Map(), escala: null })

function anotar(demonstracao, r) {
  const entregue = Number(r.VL_CONTA)
  const valor = entregue * ESCALAS[r.ESCALA_MOEDA]
  if (r.MOEDA !== 'REAL' || !Number.isFinite(valor)) {
    throw new Error(
      `${r.DENOM_CIA}: conta ${r.CD_CONTA} em ${r.MOEDA}/${r.ESCALA_MOEDA} com valor "${r.VL_CONTA}"`,
    )
  }
  // One scale for the whole statement, which is what lets the receipt say it once. It was
  // so in every filing from 2021 to 2026; one that mixes the two would need another rule.
  demonstracao.escala ??= r.ESCALA_MOEDA
  if (demonstracao.escala !== r.ESCALA_MOEDA) {
    throw new Error(`${r.DENOM_CIA}: ${demonstracao.escala} e ${r.ESCALA_MOEDA} na mesma entrega`)
  }
  // Rule 1: the two years of the filing, each in its own drawer. The year before
  // is not thrown away because rule 4 needs it.
  const coluna = r.DT_FIM_EXERC === r.DT_REFER ? demonstracao.exercicio : demonstracao.anterior
  const jaVeio = coluna.get(r.CD_CONTA)
  // The same row twice is common and harmless. The same account with two values
  // is not: Brasil Terrenos filed its 2025 equity as 4,631,389 and as 4,471,389,
  // both adding up with the rest of the balance. Taking the last one is a guess.
  if (jaVeio && jaVeio.valor !== valor) jaVeio.emConflito = { entregue }
  if (!jaVeio) coluna.set(r.CD_CONTA, { valor, entregue, rotulo: r.DS_CONTA.trim() })
}

/** Where the CVM serves a filing, by its number. The page builds the address from the number. */
export const enderecoDaEntrega = (documento) =>
  `http://www.rad.cvm.gov.br/ENETCONSULTA/frmDownloadDocumento.aspx?CodigoInstituicao=1&NumeroSequencialDocumento=${documento}`

/**
 * The number of a filing, after checking that the address in the index is the one the
 * page is going to build. It was, in the 4,423 rows from 2021 to 2026. The day the CVM
 * changes it, the collection stops, and not the link of every receipt.
 */
function numeroDa(r) {
  if (r.LINK_DOC !== enderecoDaEntrega(r.ID_DOC)) {
    throw new Error(`${r.DENOM_CIA}: a entrega ${r.ID_DOC} mudou de endereço: ${r.LINK_DOC}`)
  }
  return Number(r.ID_DOC)
}

/**
 * The filings of one year, with only the accounts used here.
 *
 * WHO FILED COMES FROM THE INDEX, `dfp_cia_aberta_<ano>.csv`, and not from the
 * statements: reading only the consolidated ones is how 230 of the 675 filers of
 * 2025 disappeared without a word. The index also says which version is the
 * newest, for the whole filing at once.
 */
export function entregasDoAno(ano, arquivo) {
  const entregas = new Map()
  for (const r of lerCsv(arquivo.ler(`dfp_cia_aberta_${ano}.csv`))) {
    const chave = `${r.CNPJ_CIA}|${r.DT_REFER}`
    const versao = Number(r.VERSAO)
    const documento = numeroDa(r)
    const jaVeio = entregas.get(chave)
    // The same version can come in twice, with two numbers: Inter & Co filed version 1
    // of 2021 on April 20 and again on the 26th. The rows of both are in the file, and
    // the one to cite is the last to arrive.
    if (jaVeio && (versao - jaVeio.versao || documento - jaVeio.documento) <= 0) continue
    entregas.set(chave, {
      cnpj: r.CNPJ_CIA,
      nome: r.DENOM_CIA.trim(),
      refer: r.DT_REFER,
      versao,
      documento,
      recebidaEm: r.DT_RECEB,
      consolidado: demonstracaoVazia(),
      individual: demonstracaoVazia(),
    })
  }
  for (const [base, sufixo] of [
    ['consolidado', 'con'],
    ['individual', 'ind'],
  ]) {
    for (const peca of PECAS) {
      const linhas = lerCsv(
        arquivo.ler(`dfp_cia_aberta_${peca}_${sufixo}_${ano}.csv`),
        (campos, coluna) => CODIGOS_USADOS.has(campos[coluna.CD_CONTA]),
      )
      for (const r of linhas) {
        const entrega = entregas.get(`${r.CNPJ_CIA}|${r.DT_REFER}`)
        if (entrega && Number(r.VERSAO) === entrega.versao) anotar(entrega[base], r)
      }
    }
  }
  return [...entregas.values()]
}

/**
 * The newest year whose file is COMPLETE, counted in filers.
 *
 * The year cannot be the calendar's. On 2026-12-24 the CVM already had a file for
 * 2026, with the 9 companies that close before December; in the first days of
 * January that will be the newest file there is, and a table built on it would
 * have nine rows. A year counts as complete with 90% of the filers of the year
 * before: from 2022 to 2025 that proportion went from 95% to 100%.
 *
 * `quantos(ano)` answers 0 for a file the CVM has not published yet.
 */
export async function anoCompleto(anoAtual, quantos) {
  for (let ano = anoAtual; ano > anoAtual - 4; ano--) {
    const deste = await quantos(ano)
    if (deste > 0 && deste >= 0.9 * (await quantos(ano - 1))) return ano
  }
  throw new Error(`nenhum arquivo completo da CVM entre ${anoAtual - 3} e ${anoAtual}`)
}

// ── consolidated or individual (rule 3) ───────────────────────────────────

/** A statement with no total assets is a form sent in blank, not a company with nothing. */
const preenchida = (demonstracao) => (demonstracao.exercicio.get('1')?.valor ?? 0) !== 0

/**
 * ONE BASIS PER COMPANY, the one of its newest filing, for every number and every
 * year. Mixing them would compare the group in one year with the parent company
 * alone in another.
 */
export const baseDe = (entrega) =>
  ['consolidado', 'individual'].find((base) => preenchida(entrega[base])) ?? null

// ── the declared scale, checked against the next filing (rule 4) ──────────

const CONTAS_DA_ESCALA = ['1', '2.01', '2.02', '2.03', '3.01', '3.11']

/**
 * How many times bigger one year is in the NEXT filing than it was in its own.
 *
 * The filing of 2024 repeats the balance of 2023 in the second column, so the same
 * amount is on file twice. It has to be 1; restatements move it a little. The
 * median, because one restated account is normal and all of them is not.
 */
function mesmoAnoDuasVezes(antes, depois) {
  const vezes = []
  for (const codigo of CONTAS_DA_ESCALA) {
    const a = antes.exercicio.get(codigo)?.valor
    const b = depois.anterior.get(codigo)?.valor
    if (a && b) vezes.push(b / a)
  }
  return vezes.sort((x, y) => x - y)[Math.floor(vezes.length / 2)] ?? 1
}

/**
 * The factor that puts each filing of the series in reais, or `null` when nobody
 * can tell which of the scales is the wrong one.
 *
 * Measured over the filings of 2021 to 2025: 28 times a company changed the
 * declared scale. In 13 the values followed and the second column agrees. In 15
 * the digits stayed the same, so one of the two declarations is false. In 13 of
 * those 15 the thousands are what most years say, and that is the reading kept
 * here. In the other two most years say units: for a gas pipeline network with
 * 7,353,022 of revenue, where it has to be thousands, and for a securitizer with
 * 2,024,391 of assets, where it may well be units. Nothing in the file tells the
 * two apart, so there the money is left blank instead of guessed. The ratios inside
 * one filing do not depend on this.
 */
export function fatoresDeEscala(serie) {
  let degrau = 0
  const degraus = serie.map((demonstracao, i) => {
    if (i > 0) {
      const vezes = Math.abs(mesmoAnoDuasVezes(serie[i - 1], demonstracao))
      if (vezes > 500 && vezes < 2000) degrau += 1
      if (vezes > 1 / 2000 && vezes < 1 / 500) degrau -= 1
    }
    return degrau
  })
  const maior = Math.max(...degraus)
  if (Math.min(...degraus) === maior) return serie.map(() => 1)
  if (degraus.filter((d) => d === maior).length * 2 <= serie.length) return null
  return degraus.map((d) => 1000 ** (maior - d))
}

// ── the ratios, with the reason when there is none (rule 5) ───────────────

const semReceita = (v) => (v === 0 ? 'receita-zero' : v < 0 ? 'receita-negativa' : null)
const semPatrimonio = (v) => (v === 0 ? 'patrimonio-zero' : v < 0 ? 'patrimonio-negativo' : null)
const semPassivoCirculante = (v) => (v <= 0 ? 'sem-passivo-circulante' : null)

function divisao(a, b, impedimento) {
  for (const parcela of [a, b]) if (parcela.valor === null) return vazio(parcela.motivo)
  const motivo = impedimento(b.valor)
  return motivo ? vazio(motivo) : cheio(a.valor / b.valor)
}

// ── the same formula with nothing checked ─────────────────────────────────

/** The digits of a line in the scale the company declared, whatever its label says. */
function semConferir(demonstracao, nome) {
  const linha = linhaDe(demonstracao, nome)
  // Two values for one account: there is no single sum to do, checked or not.
  if (!linha || linha.outroValor !== undefined) return null
  return linha.valor * ESCALAS[demonstracao.escala]
}

/**
 * A result with the number the plain formula gives, when that is another number.
 * `Infinity` and `NaN` are not: with no revenue the formula gives nothing at all, and
 * a cell that would be blank anyway has nothing to strike out.
 */
const comIngenuo = (resultado, ingenuo) =>
  ingenuo === null || !Number.isFinite(ingenuo) || ingenuo === resultado.valor
    ? resultado
    : { ...resultado, ingenuo }

const razaoIngenua = (parcelas, divisor) =>
  [...parcelas, divisor].includes(null) ? null : parcelas.reduce((a, b) => a + b) / divisor

/**
 * A profit bigger than the whole revenue did not come from the revenue, and a loss
 * bigger than it does not measure the operation either. The number is right, so it
 * stays; the mark is what keeps it out of the ranking.
 */
function margem(resultado, receita) {
  const m = divisao(resultado, receita, semReceita)
  return m.valor !== null && Math.abs(m.valor) > 1 ? { ...m, alerta: 'maior-que-a-receita' } : m
}

/**
 * NUMBERS THAT ARE RIGHT AND ASK FOR A SECOND LOOK. They stay in the ranking; the mark
 * takes the warning of the glossary to the company it is about.
 *
 * A profit above the operating result: 3.11 is 3.05 plus the financial result, the tax
 * and what was discontinued, so the difference came from one of those three. It is on
 * every number made of that profit: Minupar was first in return on equity, 272.0%, with
 * nothing on the cell, while the net margin of the same row was marked.
 */
function comLucroDeFora(razao, lucro, operacional) {
  const alem = lucro.valor > 0 && operacional.valor !== null && lucro.valor > operacional.valor
  return alem && razao.valor !== null && !razao.alerta
    ? { ...razao, ressalva: 'alem-da-operacao' }
    : razao
}
/**
 * A high return over a small equity. The two limits are a choice, and the README says
 * them: more than 20% a year, owing more than five times the equity. It comes after the
 * other mark and takes its place: this one is about the return itself, and the other is
 * also on the net margin of the same row.
 */
const RETORNO_ALTO = 0.2
const DIVIDA_ALTA = 5
const comBasePequena = (retorno, alavancagem) =>
  retorno.valor > RETORNO_ALTO && alavancagem.valor > DIVIDA_ALTA
    ? { ...retorno, ressalva: 'patrimonio-pequeno' }
    : retorno

const anosEntre = (de, ate) =>
  Number(ate.slice(0, 4)) -
  Number(de.slice(0, 4)) +
  (Number(ate.slice(5, 7)) - Number(de.slice(5, 7))) / 12

/**
 * TEN DECIMALS, BECAUSE A POWER IS NOT THE SAME EVERYWHERE. A division gives the same bits on
 * any machine; `**` does not. On 2026-12-24 the same rows gave 19 rates with another last
 * digit on a server of GitHub than on the computer that had written the file, and the Monday
 * check would have proposed those 19 every week, for nothing that happened.
 */
const taxaAnual = (vezes, anos) => Math.round((vezes ** (1 / anos) - 1) * 1e10) / 1e10

/**
 * The compound yearly rate of the revenue, with the two dates it was measured
 * between. `receitas` comes in date order, one per fiscal year.
 *
 * ONLY THE YEARS WITH THE LABEL OF THE NEWEST ONE. IRB's 3.01 was "Receitas das
 * Operações" until 2022 and insurance revenue under IFRS 17 from 2023 on. They are
 * two measures under one code, and a rate across the two is a rate of nothing.
 *
 * `declarada` is the same revenue before the label and the scale were looked at, and
 * what the plain formula would use.
 */
export function crescimentoDe(receitas) {
  const conferido = crescimentoConferido(receitas)
  const [primeira, ultima] = [receitas[0], receitas.at(-1)]
  // A revenue that ended in zero fell 100%, and that is what happened: the cell has no
  // rate because there is no base, but the formula is not telling a lie to strike out.
  if (!primeira.declarada || !ultima.declarada || primeira === ultima) return conferido
  const anos = anosEntre(primeira.refer, ultima.refer)
  const resultado = comIngenuo(conferido, taxaAnual(ultima.declarada / primeira.declarada, anos))
  if (resultado.valor === null || resultado.ingenuo === undefined) return resultado
  const outraEscala = receitas.some((r) => r.valor !== null && r.valor !== r.declarada)
  return { ...resultado, correcao: outraEscala ? 'escala' : 'outra-medida' }
}

function crescimentoConferido(receitas) {
  const ultima = receitas.at(-1)
  if (ultima.valor === null) return vazio(ultima.motivo)
  const serie = receitas.filter((r) => r.valor !== null && r.rotulo === ultima.rotulo)
  if (serie.length < 2) return vazio('serie-curta')
  const [primeira] = serie
  // From a loss to a profit there is no rate, and from zero there is no base.
  if (primeira.valor <= 0 || ultima.valor <= 0) return vazio('receita-sem-base')
  const anos = anosEntre(primeira.refer, ultima.refer)
  return {
    valor: taxaAnual(ultima.valor / primeira.valor, anos),
    de: primeira.refer,
    ate: ultima.refer,
  }
}

// ── the shares and their codes (rule 7) ───────────────────────────────────

// WHAT IS A SHARE, said by type. Subscription warrants also carry a code with the
// shape of a share's (VIVR11, BEEF11), and they are not the company.
const ACAO =
  /^(?:Ações Ordinárias|Ações Preferenciais|Units|BDRs|Certificados de depósito de valores mobiliários)$/i
// The exchange itself trades as B3SA3: the four characters are not always letters.
const CODIGO = /^[A-Z][A-Z0-9]{3}\d{1,2}$/
// Over the counter some codes end in B (EQMA3B). Good for looking a company up.
const CODIGO_DE_BALCAO = /^[A-Z][A-Z0-9]{3}\d{1,2}B?$/

/**
 * ON THE EXCHANGE, by what the company declared about the share: the market, or a listing
 * segment that exists nowhere else. In the forms of 2026 those three segments come with
 * "Bolsa" in 283 rows out of 285. The other two are Multilaser, that left the market
 * blank, and Brisanet, that wrote "Balcão Não-Organizado" next to "Novo Mercado".
 */
const SEGMENTO_DA_BOLSA = /^(?:Novo Mercado|Nível [12] de Governança Corporativa)$/
const naBolsa = (l) => l.Mercado === 'Bolsa' || SEGMENTO_DA_BOLSA.test(l.Segmento)

const ordemDeCodigo = (a, b) =>
  a.slice(0, 4) === b.slice(0, 4) ? Number(a.slice(4)) - Number(b.slice(4)) : a < b ? -1 : 1

const umAnoAntes = (data) => `${Number(data.slice(0, 4)) - 1}${data.slice(4)}`

/**
 * The end of trading declared for one code, over all of its rows, or `null` while
 * one of them is still open. A company that changes listing segment closes one row
 * and opens another with the same code: Padtec's PDTC3 has an end in 2021 and
 * trades to this day.
 */
function fimDe(linhas) {
  let ultimo = null
  for (const l of linhas) {
    const em = l.Data_Fim_Negociacao || l.Data_Fim_Listagem
    // C&A declares that CEAB3 stopped trading on the very day it started. That is a
    // field filled in by reflex, not an end.
    if (!em || em <= l.Data_Inicio_Negociacao) return null
    if (!ultimo || em > ultimo.em) ultimo = { em, listagem: l.Data_Fim_Listagem !== '' }
  }
  return ultimo
}

/**
 * What the company's registration form (FCA) says about its shares.
 *
 * ONLY THE ONES ON THE EXCHANGE put a company in the table, and by the same measure for
 * all of them. Until 2026-12-24 one over the counter was in when its code had no B at the
 * end: MRS was in, and Rumo Malha Norte, from the same market, was out.
 *
 * `emBolsa: false` with an `encerradaEm`: every share left the exchange before the fiscal
 * year on screen began. Without it, there was none there; and `noBalcao` says whether the
 * form has shares over the counter.
 */
export function papeisDe(linhas, refer) {
  // A form with neither market nor segment does not say the share trades. That is
  // Schlosser, whose "SC303" would otherwise pass for a code.
  const acoes = linhas
    .filter((l) => ACAO.test(l.Valor_Mobiliario) && (l.Mercado || l.Segmento))
    .map((l) => ({ ...l, codigo: l.Codigo_Negociacao.trim().toUpperCase() }))
  const grupos = new Map()
  for (const l of acoes.filter(naBolsa)) grupos.set(l.codigo, [...(grupos.get(l.codigo) ?? []), l])

  const inicio = umAnoAntes(refer)
  const vivos = []
  const encerrados = []
  const antigos = []
  for (const [codigo, daqui] of grupos) {
    const papel = { codigo, valido: CODIGO.test(codigo), mercado: daqui[0].Mercado }
    const fim = fimDe(daqui)
    if (!fim) vivos.push(papel)
    else (fim.em > inicio ? encerrados : antigos).push({ ...papel, ...fim })
  }

  // A FORM THAT SAYS TWO THINGS. Raízen declares that RAIZ4, its only share, stopped
  // trading in 2021, 36 days after it began, and that it is still listed. With no
  // other code open there is nothing for the company to have changed to, so the code
  // stays, and the date that was not used goes along with it. In FICA the day after
  // the end of FIEI3 is the first day of CRDE3: that is a code that was replaced.
  const fimIgnorado = vivos.length + encerrados.length ? [] : antigos.filter((p) => !p.listagem)
  vivos.push(...fimIgnorado)
  const ultimoFim = antigos
    .map((p) => p.em)
    .sort()
    .at(-1)

  const emBolsa = vivos.length + encerrados.length > 0
  const comCodigo = [...vivos, ...encerrados].filter((p) => p.valido)
  const datados = (lista) =>
    lista
      .filter((p) => p.valido || !comCodigo.length)
      .map(({ codigo, em }) => ({ codigo, em }))
      .sort((a, b) => ordemDeCodigo(a.codigo, b.codigo))
  const mercados = new Set((vivos.length ? vivos : encerrados).map((p) => p.mercado))
  return {
    emBolsa,
    encerradaEm: emBolsa ? null : (ultimoFim ?? null),
    noBalcao: acoes.some((l) => !naBolsa(l)),
    // Every code in the form, for whoever looks up a company that is not in the table.
    codigos: [...new Set(acoes.map((l) => l.codigo))]
      .filter((codigo) => CODIGO_DE_BALCAO.test(codigo))
      .sort(),
    tickers: vivos
      .filter((p) => p.valido)
      .map((p) => p.codigo)
      .sort(ordemDeCodigo),
    encerrados: datados(encerrados),
    fimIgnorado: datados(fimIgnorado),
    // What was typed where the code should be, when nothing typed is a code.
    // An empty string is the field left blank, which JBS N.V. did.
    codigoDeclarado: comCodigo.length ? null : (vivos[0]?.codigo ?? null),
    mercado: mercados.has('Bolsa') || mercados.has('') ? null : ([...mercados][0] ?? null),
  }
}

/**
 * CNPJ → the rows of its newest form: the last year, and in it the highest version,
 * which the index gives. A form with no securities is an empty list, and that is
 * different from no form at all.
 */
function fichasDe(fca) {
  const fichas = new Map()
  for (const [ano, arquivo] of [...fca].sort(([a], [b]) => a - b)) {
    const doAno = new Map()
    for (const r of lerCsv(arquivo.ler(`fca_cia_aberta_${ano}.csv`))) {
      const versao = Math.max(Number(r.VERSAO), doAno.get(r.CNPJ_CIA)?.versao ?? 0)
      doAno.set(r.CNPJ_CIA, { versao, linhas: [] })
    }
    for (const l of lerCsv(arquivo.ler(`fca_cia_aberta_valor_mobiliario_${ano}.csv`))) {
      const ficha = doAno.get(l.CNPJ_Companhia)
      if (ficha?.versao === Number(l.Versao)) ficha.linhas.push(l)
    }
    for (const [cnpj, { linhas }] of doAno) fichas.set(cnpj, linhas)
  }
  return fichas
}

/**
 * CNPJ → the day the CVM cancelled the registration, only for who has none in
 * force. A company can have two rows, the old registration and the current one.
 */
function cancelamentosDe(cadastro) {
  const vigentes = new Set()
  const cancelados = new Map()
  for (const r of lerCsv(cadastro)) {
    if (r.SIT !== 'CANCELADA') vigentes.add(r.CNPJ_CIA)
    else if (r.DT_CANCEL > (cancelados.get(r.CNPJ_CIA) ?? '')) {
      cancelados.set(r.CNPJ_CIA, r.DT_CANCEL)
    }
  }
  for (const cnpj of vigentes) cancelados.delete(cnpj)
  return cancelados
}

// ── one company ───────────────────────────────────────────────────────────

/** The fiscal years a company is read over, its newest one included. */
const JANELA = 5
const anoDe = (entrega) => Number(entrega.refer.slice(0, 4))

/**
 * The filings of one company, one per year (the last to close), in date order. Five years
 * counted from ITS newest one, and not from everybody's: who is late has the same window.
 */
function porAno(entregas) {
  const anos = new Map()
  for (const e of [...entregas].sort((a, b) => (a.refer < b.refer ? -1 : 1))) {
    anos.set(anoDe(e), e)
  }
  const ultimo = Math.max(...anos.keys())
  return [...anos.values()].filter((e) => anoDe(e) > ultimo - JANELA)
}

/** What the numbers of a company are made from: which statement, which years, which scale. */
function leituraDe(entregas) {
  const ultima = entregas.at(-1)
  const base = baseDe(ultima)
  const serie = entregas.filter((e) => preenchida(e[base]))
  // B100 filed three years: the newest consolidated, the two before it only as the
  // individual one. "One year only" would not be true of it.
  const soUmNestaBase = serie.length === 1 && entregas.some((e) => e !== ultima && baseDe(e))
  return { ultima, base, serie, soUmNestaBase, fatores: fatoresDeEscala(serie.map((e) => e[base])) }
}

/** The revenue as declared, for the company whose declaration was not the one used. */
const receitaRiscada = (emReais, declarada) =>
  declarada === null || declarada === emReais
    ? {}
    : {
        receitaRiscada:
          emReais === null
            ? { ingenuo: declarada, motivo: 'escala-indefinida' }
            : { ingenuo: declarada, correcao: 'escala' },
      }

function companhia({ ultima, base, serie, soUmNestaBase, fatores }, papeis, canceladoEm) {
  const { cnpj, nome, refer } = ultima

  const atual = (qual) => quantia(ultima[base], qual, nome)
  const ativoCirculante = atual('ativoCirculante')
  const passivoCirculante = atual('passivoCirculante')
  const passivoNaoCirculante = atual('passivoNaoCirculante')
  const patrimonio = atual('patrimonio')
  const receita = atual('receita')
  const lucro = atual('lucro')
  const operacional = atual('operacional')

  const exigivel = [passivoCirculante, passivoNaoCirculante].find((p) => p.valor === null) ?? {
    valor: passivoCirculante.valor + passivoNaoCirculante.valor,
  }
  const emReais = (parcela) =>
    fatores && parcela.valor !== null ? parcela.valor * fatores.at(-1) : null

  // The same lines, with nobody asking what they are.
  const cru = (qual) => semConferir(ultima[base], qual)
  const exigivelCru = [cru('passivoCirculante'), cru('passivoNaoCirculante')]
  const margemLiquida = comIngenuo(
    margem(lucro, receita),
    razaoIngenua([cru('lucro')], cru('receita')),
  )
  const retorno = comIngenuo(
    divisao(lucro, patrimonio, semPatrimonio),
    razaoIngenua([cru('lucro')], cru('patrimonio')),
  )
  const alavancagem = comIngenuo(
    divisao(exigivel, patrimonio, semPatrimonio),
    razaoIngenua(exigivelCru, cru('patrimonio')),
  )

  const crescimento = crescimentoDe(
    serie.map((e, i) => {
      const r = quantia(e[base], 'receita', nome)
      return {
        ...(fatores ? r : vazio('escala-indefinida')),
        refer: e.refer,
        valor: fatores && r.valor !== null ? r.valor * fatores[i] : null,
        declarada: semConferir(e[base], 'receita'),
      }
    }),
  )

  return {
    cnpj,
    nome,
    tickers: papeis.tickers,
    codigoDeclarado: papeis.codigoDeclarado,
    encerrados: papeis.encerrados,
    fimIgnorado: papeis.fimIgnorado,
    mercado: papeis.mercado,
    registroCanceladoEm: canceladoEm ?? null,
    exercicio: refer,
    base,
    escala: !fatores ? 'indefinida' : fatores.at(-1) === 1 ? 'declarada' : 'corrigida',
    receita: emReais(receita),
    ...receitaRiscada(emReais(receita), cru('receita')),
    lucro: emReais(lucro),
    patrimonio: emReais(patrimonio),
    ativoTotal: emReais(atual('ativoTotal')),
    indicadores: {
      margemLiquida: comLucroDeFora(margemLiquida, lucro, operacional),
      margemOperacional: comIngenuo(
        margem(operacional, receita),
        razaoIngenua([cru('operacional')], cru('receita')),
      ),
      retornoSobrePatrimonio: comBasePequena(
        comLucroDeFora(retorno, lucro, operacional),
        alavancagem,
      ),
      liquidezCorrente: comIngenuo(
        divisao(ativoCirculante, passivoCirculante, semPassivoCirculante),
        razaoIngenua([cru('ativoCirculante')], cru('passivoCirculante')),
      ),
      alavancagem,
      crescimentoDeReceita:
        crescimento.motivo === 'serie-curta' && soUmNestaBase
          ? vazio('um-ano-nesta-base')
          : crescimento,
    },
  }
}

/** The quantities in the formulas of the page. `ativoTotal` is in none of them. */
const NOS_INDICADORES = Object.keys(CONTAS).filter((nome) => nome !== 'ativoTotal')

/**
 * THE RECEIPT OF A ROW, with nothing calculated in it: the filings of the years on
 * screen, each with its number, version and date, and the lines of the newest one.
 *
 * `escala` is what the company declared, and `vezes` is what takes the digits to reais.
 * In Padtec they disagree, and that is the information.
 */
function reciboDe({ ultima, base, serie, fatores }) {
  const linhas = NOS_INDICADORES.map((nome) => [nome, linhaDe(ultima[base], nome)])
  return {
    linhas: Object.fromEntries(linhas.filter(([, linha]) => linha)),
    entregas: serie.map((e, i) => ({
      refer: e.refer,
      documento: e.documento,
      versao: e.versao,
      recebidaEm: e.recebidaEm,
      escala: e[base].escala,
      vezes: fatores && ESCALAS[e[base].escala] * fatores[i],
      receita: linhaDe(e[base], 'receita')?.valor ?? null,
      rotulo: linhaDe(e[base], 'receita')?.rotulo ?? null,
    })),
  }
}

/**
 * Why a company that filed is not in the table, or `null` when it is. In this
 * order: whoever has no share on the exchange is out for that, bank or not.
 */
function motivoDeFora(entrega, linhas, papeis) {
  if (!linhas) return { motivo: 'sem-ficha-cadastral', detalhe: null }
  if (papeis.encerradaEm) return { motivo: 'negociacao-encerrada', detalhe: papeis.encerradaEm }
  if (!papeis.emBolsa) {
    return { motivo: papeis.noBalcao ? 'so-no-balcao' : 'sem-acao-em-bolsa', detalhe: null }
  }
  const base = baseDe(entrega)
  if (!base) return { motivo: 'demonstracao-zerada', detalhe: null }
  // The revenue of a financial institution is interest, and with it comes another
  // chart of accounts from top to bottom. In the 26 filings of 2025 with this
  // label, 2.03 is not the equity in any of them.
  if (quantia(entrega[base], 'receita', entrega.nome).motivo === 'conta-diferente') {
    return { motivo: 'plano-de-banco', detalhe: entrega[base].exercicio.get('3.01').rotulo }
  }
  return null
}

// ── the dataset ───────────────────────────────────────────────────────────

/** The value that appears most. A tie goes to the newest date. */
function maisComum(valores) {
  const vezes = new Map()
  for (const v of valores) vezes.set(v, (vezes.get(v) ?? 0) + 1)
  return [...vezes].sort(([a, n], [b, m]) => m - n || (a < b ? 1 : -1))[0]?.[0] ?? null
}

/**
 * `dfp` and `fca` map a year to an open file, `{ ler(nome) → Buffer }`; `cadastro`
 * is the CSV of the CVM's register; `ano` is the newest complete year of the DFP.
 *
 * WHO FILED IN `ano`, OR AFTER IT, COMES OUT ON ONE SIDE OR THE OTHER: in
 * `empresas`, or in `foraDoConjunto` with the reason.
 *
 * AND SO DOES WHO IS LATE (rule 8): filed the year before, nothing since, and the register
 * does not say it was cancelled. It is shown by the statement it has, with the date on the
 * row. `ano` moves on with 90% of the filers, so in the week it does there are up to
 * seventy of them, and one can be Vale.
 */
export function derivar({ dfp, fca, cadastro, ano }) {
  const fichas = fichasDe(fca)
  const cancelamentos = cancelamentosDe(cadastro)
  const porCnpj = new Map()
  const entregaram = new Set()
  for (const [doAno, arquivo] of [...dfp].sort(([a], [b]) => a - b)) {
    for (const e of entregasDoAno(doAno, arquivo)) {
      porCnpj.set(e.cnpj, [...(porCnpj.get(e.cnpj) ?? []), e])
      const atrasada = doAno === ano - 1 && !cancelamentos.has(e.cnpj)
      if (doAno >= ano || atrasada) entregaram.add(e.cnpj)
    }
  }

  const empresas = []
  const recibos = new Map()
  const foraDoConjunto = []
  for (const cnpj of [...entregaram].sort()) {
    const entregas = porAno(porCnpj.get(cnpj))
    const ultima = entregas.at(-1)
    const base = baseDe(ultima)
    // Every account of every filer, published or not: a label never seen before
    // stops the collection wherever it shows up.
    if (base) for (const nome of Object.keys(CONTAS)) quantia(ultima[base], nome, ultima.nome)

    const linhas = fichas.get(cnpj)
    const papeis = papeisDe(linhas ?? [], ultima.refer)
    const fora = motivoDeFora(ultima, linhas, papeis)
    const { codigos } = papeis
    if (fora) {
      foraDoConjunto.push({ cnpj, nome: ultima.nome, codigos, exercicio: ultima.refer, ...fora })
    } else {
      const leitura = leituraDe(entregas)
      empresas.push(companhia(leitura, papeis, cancelamentos.get(cnpj)))
      recibos.set(cnpj, reciboDe(leitura))
    }
  }

  // With no revenue in reais, at the end. The CNPJ settles the ties, so that the
  // same files give the same bytes.
  empresas.sort(
    (a, b) => (b.receita ?? -Infinity) - (a.receita ?? -Infinity) || (a.cnpj < b.cnpj ? -1 : 1),
  )
  return {
    exercicio: maisComum(empresas.map((e) => e.exercicio)),
    entregues: entregaram.size,
    empresas,
    // In the order of the table, so that the two files change together in a diff.
    recibos: Object.fromEntries(empresas.map(({ cnpj }) => [cnpj, recibos.get(cnpj)])),
    foraDoConjunto,
  }
}

/**
 * NOBODY DISAPPEARS: the CNPJs that are in the index and on neither side, or on both.
 * It is empty, or the collection stops.
 *
 * `anteriores` is the index of the year before. Whoever is only there can be missing for
 * one reason, a registration the CVM cancelled.
 */
export function foraDaConta({ indice, anteriores, cadastro }, { empresas, foraDoConjunto }) {
  const vezes = new Map([...indice, ...anteriores].map((cnpj) => [cnpj, 0]))
  for (const { cnpj } of [...empresas, ...foraDoConjunto]) {
    vezes.set(cnpj, (vezes.get(cnpj) ?? 1) + 1)
  }
  const [deAgora, cancelamentos] = [new Set(indice), cancelamentosDe(cadastro)]
  const podeFaltar = (cnpj) => !deAgora.has(cnpj) && cancelamentos.has(cnpj)
  return [...vezes]
    .filter(([cnpj, n]) => n !== 1 && !(n === 0 && podeFaltar(cnpj)))
    .map(([cnpj]) => cnpj)
}

/**
 * The JSON of the artifact. An object with nothing nested in it takes one line, so
 * that a pull request that updates the data shows one changed line per changed
 * number, and not a brace.
 */
export function escrever(valor) {
  const linha = (v, recuo) => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v)
    const lista = Array.isArray(v)
    const [abre, fecha] = lista ? '[]' : '{}'
    const itens = Object.entries(v).map(([k, x]) => [lista ? '' : `${JSON.stringify(k)}: `, x])
    if (!itens.length) return abre + fecha
    const dentro = `${recuo}  `
    const folha = itens.every(([, x]) => x === null || typeof x !== 'object')
    const partes = itens.map(([k, x]) => k + linha(x, dentro))
    if (folha) return lista ? `[${partes.join(', ')}]` : `{ ${partes.join(', ')} }`
    return `${abre}\n${partes.map((p) => dentro + p).join(',\n')}\n${recuo}${fecha}`
  }
  return `${linha(valor, '')}\n`
}
