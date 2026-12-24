/**
 * WHAT THE TABLE SHOWS AND IN WHICH ORDER, without the table. It is here, and not in
 * `components/companhias.tsx`, because Node runs a `.ts` and does not run a `.tsx`:
 * this way `testes/tabela.test.mjs` asks the same code the page uses.
 */
import type { Companhia, Indicador, Papel } from '@/conteudo/dados'
import type { Glossario } from '@/conteudo/glossario'

import { preencher, type Formatos } from './formatos.ts'

type Textos = Pick<Glossario, 'avisos' | 'mercados'>
type Leituras = Pick<Glossario, 'leitura'>

/** Without accents and without case: nobody types the Í of RAÍZEN into a search box. */
const simples = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()

/** What the CVM shortens and people write out: "BCO BRASIL S.A." is Banco do Brasil. */
const porInteiro = (texto: string) =>
  simples(texto)
    .replace(/\bBCO\b/g, 'BANCO')
    .replace(/\bCIA\b/g, 'COMPANHIA')

/**
 * Whether a search finds something with these names: every word of it, in any order, and
 * without the ones that join the others.
 */
export function acha(busca: string, nomes: string[]): boolean {
  const onde = porInteiro(nomes.join(' '))
  return porInteiro(busca)
    .split(/\s+/)
    .filter((palavra) => !/^(?:D[AEO]S?|E)?$/.test(palavra))
    .every((palavra) => onde.includes(palavra))
}

/** By name or by code. A code that stopped trading is still how somebody looks a company up. */
export const filtrar = (companhias: Companhia[], busca: string): Companhia[] =>
  busca.trim()
    ? companhias.filter((c) =>
        acha(busca, [
          c.nome,
          ...c.tickers,
          ...c.encerrados.map((p) => p.codigo),
          c.codigoDeclarado ?? '',
        ]),
      )
    : companhias

/**
 * THE TWO READINGS OF THE TABLE. `conferida` is the one the page opens in, with and without
 * JavaScript. `ingenua` is the same filed lines and the same formulas with nothing checked:
 * neither the sign of what divides, nor the label of the account, nor the declared scale.
 */
export type Leitura = 'conferida' | 'ingenua'

/** The cell of a column, the revenue included, which is not one of the ratios. */
export const celulaDe = (c: Companhia, coluna: string): Indicador =>
  coluna === 'receita' ? { valor: c.receita, ...c.receitaRiscada } : c.indicadores[coluna]

/** What a cell puts in the ranking, in each reading. `null` is what does not compete. */
export function valorNaOrdem(
  c: Companhia,
  coluna: string,
  leitura: Leitura = 'conferida',
): number | null {
  const { valor, ingenuo, alerta } = celulaDe(c, coluna)
  if (leitura === 'ingenua') return ingenuo ?? valor
  return alerta ? null : valor
}

/**
 * NO VALUE ALWAYS GOES TO THE END, in both directions of the sort. Treating
 * absence as zero would put the companies missing the datum at the top of
 * "smallest first", as if they were the best at that indicator — the worst
 * possible outcome for a table that promises to say where every number
 * comes from.
 *
 * A MARKED NUMBER DOES NOT COMPETE EITHER. The 16,320% margin of a company with
 * R$ 659 thousand of revenue is arithmetic, not first place. In the naive reading it is:
 * whoever checks nothing has no mark to go by.
 */
export function ordenar(
  companhias: Companhia[],
  coluna: string,
  desc: boolean,
  leitura: Leitura = 'conferida',
): Companhia[] {
  if (coluna === 'empresa') {
    const [a, b] = desc ? [-1, 1] : [1, -1]
    return [...companhias].sort((x, y) => (simples(x.nome) > simples(y.nome) ? a : b))
  }
  const valorDe = (c: Companhia) => valorNaOrdem(c, coluna, leitura)
  return [...companhias].sort((a, b) => {
    const x = valorDe(a)
    const y = valorDe(b)
    if (x === null && y === null) return 0
    if (x === null) return 1
    if (y === null) return -1
    return desc ? y - x : x - y
  })
}

/**
 * THE PLACE OF EACH COMPANY IN THE WHOLE RANKING, by CNPJ. It is for the table with a
 * filter on: counted over what is on the screen, whoever is searched for alone would be in
 * first place. Who has no number to compete with has no place.
 */
export const lugares = (companhias: Companhia[], coluna: string, desc: boolean, leitura: Leitura) =>
  new Map(
    coluna === 'empresa'
      ? []
      : ordenar(companhias, coluna, desc, leitura)
          .filter((c) => valorNaOrdem(c, coluna, leitura) !== null)
          .map((c, i) => [c.cnpj, i + 1]),
  )

/** How many cells have a number the plain formula gives and the table does not stand by. */
export const quantosRiscados = (companhias: Companhia[]) =>
  companhias
    .flatMap((c) => [celulaDe(c, 'receita'), ...Object.values(c.indicadores)])
    .filter((celula) => celula.ingenuo !== undefined).length

/**
 * WHO WOULD BE AMONG THE FIRST IF NOBODY CHECKED, in the order and the direction on
 * screen. When the ranking is redone they fall to the end of a table of over three hundred
 * rows, which is the same as vanishing; this is the list that says where they went.
 *
 * `companhias` is ALL of them, whatever the filter: the top 10 of a search with one result
 * is that result, and for a week the page said Padtec would be in the top 10 by revenue.
 */
export const riscadosDoTopo = (
  companhias: Companhia[],
  coluna: string,
  desc: boolean,
  quantos: number,
) =>
  coluna === 'empresa'
    ? []
    : ordenar(companhias, coluna, desc, 'ingenua')
        .slice(0, quantos)
        .filter((c) => celulaDe(c, coluna).ingenuo !== undefined)

/**
 * THE HEADLINE, OR `null` WHEN THE DATA DOES NOT SUPPORT IT: the best return on equity the
 * plain formula finds, if it belongs to a company that lost money and owes more than it
 * has. On the day a refreshed table puts somebody else there, the page opens with its
 * ordinary title, and not with a sentence that stopped being true.
 */
export function manchete(companhias: Companhia[]) {
  const [campea] = ordenar(companhias, 'retornoSobrePatrimonio', true, 'ingenua')
  const { ingenuo, motivo } = campea.indicadores.retornoSobrePatrimonio
  return ingenuo !== undefined && motivo === 'patrimonio-negativo' && (campea.lucro ?? 0) < 0
    ? { campea, retorno: ingenuo, prejuizo: -campea.lucro! }
    : null
}

/** What the page and the README open with: what the data says, or the ones of `site.json`. */
export function abertura(
  companhias: Companhia[],
  { leitura: { manchete: molde } }: Leituras,
  { titulo, subtitulo }: { titulo: string; subtitulo: string },
  f: Formatos,
) {
  const achado = manchete(companhias)
  if (!achado) return { titulo, subtitulo }
  const partes = {
    n: companhias.length,
    campea: achado.campea.nome,
    prejuizo: f.porExtenso(achado.prejuizo),
    retorno: f.indicador(achado.retorno, 'porcento'),
  }
  return {
    titulo: preencher(molde.titulo, partes),
    subtitulo: preencher(molde.subtitulo, partes),
  }
}

/**
 * THE CARD OF A SHARED LINK, in words: the number of the headline, struck out, and whose it
 * is. `alt` is the same thing read out loud, put together here and written nowhere, or it
 * would go on describing the number of last year. `null` for the same reason as `manchete`.
 */
export function cartao(
  companhias: Companhia[],
  { leitura: { cartao: molde, riscado } }: Leituras,
  f: Formatos,
) {
  const achado = manchete(companhias)
  if (!achado) return null
  const numero = f.indicador(achado.retorno, 'porcento')
  const frases = [
    preencher(molde.lugar, { n: companhias.length }),
    preencher(molde.prejuizo, { prejuizo: f.porExtenso(achado.prejuizo) }),
  ]
  const alt = `${molde.rotulo}: ${numero}, ${riscado}. ${frases.join(' ')}`
  return { rotulo: molde.rotulo, numero, frases, alt }
}

/** The same date once: "TEKA3 TEKA4 até 24/03/2025", and not two sentences. */
export function porData(papeis: Papel[], molde: string, f: Formatos) {
  const datas = [...new Set(papeis.map((p) => p.em))]
  return datas.map((em) =>
    preencher(molde, {
      codigos: papeis
        .filter((p) => p.em === em)
        .map((p) => p.codigo)
        .join(' '),
      data: f.data(em),
    }),
  )
}

/**
 * WHAT MAKES THIS ROW DIFFERENT FROM THE OTHERS, written on the row. A number from
 * another fiscal year, or from the parent company alone, is right and is not
 * comparable with the one on the next line — and a warning in a tooltip does not
 * exist on a phone.
 */
export function avisosDe(
  c: Companhia,
  { avisos: a, mercados }: Textos,
  exercicioComum: string,
  f: Formatos,
): string[] {
  const avisos: string[] = []
  if (c.exercicio !== exercicioComum) {
    // From a year before, it is not that the company closes in another month: it is late.
    const atrasada = Number(c.exercicio.slice(0, 4)) < Number(exercicioComum.slice(0, 4))
    avisos.push(preencher(atrasada ? a.atrasada : a.exercicio, { data: f.data(c.exercicio) }))
  }
  if (c.base === 'individual') avisos.push(a.individual)
  if (c.escala === 'corrigida') avisos.push(a.escalaCorrigida)
  if (c.escala === 'indefinida') avisos.push(a.escalaIndefinida)
  if (c.codigoDeclarado === '') avisos.push(a.semCodigo)
  else if (c.codigoDeclarado) {
    avisos.push(preencher(a.codigoDeclarado, { codigo: c.codigoDeclarado }))
  }
  const mercado = mercados.find((m) => m.chave === c.mercado)
  if (mercado) avisos.push(preencher(a.mercado, { mercado: mercado.texto }))
  avisos.push(...porData(c.encerrados, a.encerrado, f))
  if (c.registroCanceladoEm) {
    avisos.push(preencher(a.registroCancelado, { data: f.data(c.registroCanceladoEm) }))
  }
  return avisos
}

/** From the first to the last of five fiscal years. */
const JANELA_COMUM = 4

/**
 * The years of a growth rate measured over another window, or `null` when it is the
 * same as everybody's, which the glossary already says.
 */
export function outraJanela({ de, ate }: Indicador): string | null {
  if (!de || !ate) return null
  const [primeiro, ultimo] = [de.slice(0, 4), ate.slice(0, 4)]
  return Number(ultimo) - Number(primeiro) === JANELA_COMUM ? null : `${primeiro}–${ultimo}`
}
