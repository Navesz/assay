/**
 * THE RECEIPT OF ONE NUMBER: which filed lines go into it, in which order, and what the
 * arithmetic gives.
 *
 * It does the sum again, from the digits the company filed, and does not read the
 * answer in `empresas.json`. `testes/recibo.test.mjs` compares the two for every cell of
 * the table, so a receipt cannot show an account the number did not come from.
 *
 * It also does the sum the table refuses. A loss over a negative equity gives a
 * positive return, and the receipt of that empty cell is where the reader sees it.
 */
import type { Companhia } from '@/conteudo/dados'

/** `outra`: the code is the one of the formula and the label says it is something else. */
export type LinhaEntregue = {
  conta: string
  rotulo: string
  valor: number
  outra?: boolean
  outroValor?: number
}

/** One filing. `escala` is what the company declared, `vezes` what takes the digits to reais. */
export type Entrega = {
  refer: string
  documento: number
  versao: number
  recebidaEm: string
  escala: string
  vezes: number | null
  receita: number | null
  rotulo: string | null
}

export type Registro = {
  linhas: { [quantia: string]: LinhaEntregue | undefined }
  /** One per fiscal year, in date order. The last one is where the `linhas` are from. */
  entregas: Entrega[]
}

export type Parcela = {
  operacao: '' | '+' | '÷'
  quantia: string
  linha: LinhaEntregue | null
  entrega: Entrega
}

export type Recibo = {
  /** In the order of a cash register tape: each line acts on what is above it. */
  parcelas: Parcela[]
  /** Between the two ends of a growth rate, and how many times bigger the last one is. */
  taxa: { anos: number; vezes: number } | null
  /** The fiscal years a growth rate goes past without looking at. */
  foraDaConta: Entrega[]
  /** What the arithmetic gives, used or refused. `null` when it gives nothing. */
  conta: number | null
}

/**
 * From left to right, which is how a tape adds up: (2.01 + 2.02) ÷ 2.03 needs no
 * parenthesis when the lines come in this order.
 */
const FORMULAS: Record<string, [Parcela['operacao'], string][]> = {
  receita: [['', 'receita']],
  margemLiquida: [
    ['', 'lucro'],
    ['÷', 'receita'],
  ],
  margemOperacional: [
    ['', 'operacional'],
    ['÷', 'receita'],
  ],
  retornoSobrePatrimonio: [
    ['', 'lucro'],
    ['÷', 'patrimonio'],
  ],
  liquidezCorrente: [
    ['', 'ativoCirculante'],
    ['÷', 'passivoCirculante'],
  ],
  alavancagem: [
    ['', 'passivoCirculante'],
    ['+', 'passivoNaoCirculante'],
    ['÷', 'patrimonio'],
  ],
}

const finito = (n: number) => (Number.isFinite(n) ? n : null)

function somar(parcelas: Parcela[], valorDe: (p: Parcela) => number | null): number | null {
  let total = 0
  for (const parcela of parcelas) {
    const valor = parcela.linha?.outroValor === undefined ? valorDe(parcela) : null
    if (valor === null) return null
    if (parcela.operacao === '÷') total /= valor
    else total += valor
  }
  return finito(total)
}

const mesesAte = (data: string) => Number(data.slice(0, 4)) * 12 + Number(data.slice(5, 7))

function crescimento(entregas: Entrega[]): Recibo {
  const ultima = entregas[entregas.length - 1]
  // The same account with another label is another measure: IRB until 2022.
  const primeira = entregas.find((e) => e.receita !== null && e.rotulo === ultima.rotulo) ?? ultima
  const parcelaDe = (entrega: Entrega, operacao: Parcela['operacao']): Parcela => ({
    operacao,
    quantia: 'receita',
    linha:
      entrega.receita === null || entrega.rotulo === null
        ? null
        : { conta: '3.01', rotulo: entrega.rotulo, valor: entrega.receita },
    entrega,
  })
  const foraDaConta = entregas.filter((e) => e !== ultima && e !== primeira)
  if (primeira === ultima) {
    return { parcelas: [parcelaDe(ultima, '')], taxa: null, foraDaConta, conta: null }
  }
  const parcelas = [parcelaDe(ultima, ''), parcelaDe(primeira, '÷')]
  const anos = (mesesAte(ultima.refer) - mesesAte(primeira.refer)) / 12
  // In reais, because the two ends can be in different scales.
  const vezes = somar(parcelas, ({ linha, entrega }) =>
    linha && entrega.vezes !== null ? linha.valor * entrega.vezes : null,
  )
  return {
    parcelas,
    taxa: vezes === null ? null : { anos, vezes },
    foraDaConta,
    conta: vezes === null ? null : finito(vezes ** (1 / anos) - 1),
  }
}

export function reciboDe(coluna: string, { linhas, entregas }: Registro): Recibo {
  if (coluna === 'crescimentoDeReceita') return crescimento(entregas)
  const entrega = entregas[entregas.length - 1]
  const parcelas = FORMULAS[coluna].map(([operacao, quantia]) => ({
    operacao,
    quantia,
    linha: linhas[quantia] ?? null,
    entrega,
  }))
  const conta = somar(parcelas, ({ linha }) => linha && linha.valor)
  if (coluna !== 'receita') return { parcelas, taxa: null, foraDaConta: [], conta }
  const emReais = conta === null || entrega.vezes === null ? null : conta * entrega.vezes
  return { parcelas, taxa: null, foraDaConta: [], conta: emReais }
}

/** The digits in the scale the company declared, right or wrong. */
const DECLARADA: Record<string, number> = { MIL: 1000, UNIDADE: 1 }

/**
 * THE SAME SUM WITH NOTHING CHECKED: the first and the last year as they were declared,
 * whatever the account was called in each. It is what gives the number struck out on the
 * receipt of a cell that was put right.
 */
export function contaIngenua(coluna: string, registro: Registro): number | null {
  const { entregas } = registro
  const declarada = ({ receita, escala }: Entrega) =>
    receita === null ? null : receita * DECLARADA[escala]
  const [primeira, ultima] = [entregas[0], entregas[entregas.length - 1]]
  if (coluna === 'receita') return declarada(ultima)
  if (coluna !== 'crescimentoDeReceita') return reciboDe(coluna, registro).conta
  const [a, b] = [declarada(primeira), declarada(ultima)]
  if (!a || !b || primeira === ultima) return null
  const anos = (mesesAte(ultima.refer) - mesesAte(primeira.refer)) / 12
  return finito((b / a) ** (1 / anos) - 1)
}

/** Where the CVM serves the filing: the address in its own index, over https. */
export const enderecoDaEntrega = (documento: number) =>
  `https://www.rad.cvm.gov.br/ENETCONSULTA/frmDownloadDocumento.aspx?CodigoInstituicao=1&NumeroSequencialDocumento=${documento}`

// ── the address of a receipt ──────────────────────────────────────────────

/** By the code when there is one, and by the CNPJ when the company declared none. */
const chaveDe = ({ tickers, cnpj }: Companhia) => tickers[0] ?? cnpj.replace(/\D/g, '')

/** `#PETR3/margemLiquida`. The same in both languages, so that changing one keeps the receipt. */
export const enderecoDoRecibo = (companhia: Companhia, coluna: string) =>
  `#${chaveDe(companhia)}/${coluna}`

/**
 * The code, the column and the company of an address, or `null` when it is not of a
 * receipt. Any code of the company opens it, also one that stopped trading: links get old.
 *
 * With `companhia: null` the address asks for a receipt of somebody who is not in the
 * table. That has an answer, and it is not the receipt of another company.
 */
export function lerEndereco(
  endereco: string,
  companhias: Companhia[],
  colunas: string[],
): { codigo: string; companhia: Companhia | null; coluna: string } | null {
  const [, quem, coluna] = /^#([\w.-]{1,20})\/(\w+)$/.exec(endereco) ?? []
  if (!quem || !colunas.includes(coluna)) return null
  const codigo = quem.toUpperCase()
  const companhia = companhias.find(
    (c) =>
      c.tickers.includes(codigo) ||
      c.encerrados.some((p) => p.codigo === codigo) ||
      c.cnpj.replace(/\D/g, '') === codigo,
  )
  return { codigo, companhia: companhia ?? null, coluna }
}
