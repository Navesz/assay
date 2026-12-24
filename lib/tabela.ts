/**
 * WHAT THE TABLE SHOWS AND IN WHICH ORDER, without the table. It is here, and not in
 * `components/companhias.tsx`, because Node runs a `.ts` and does not run a `.tsx`:
 * this way `testes/tabela.test.mjs` asks the same code the page uses.
 */
import type { Companhia, Indicador, Papel, glossario } from '@/conteudo/indicadores'

type Avisos = (typeof glossario)['avisos']
type Grandezas = (typeof glossario)['grandezas']

/** By name or by code. A code that stopped trading is still how somebody looks a company up. */
export function filtrar(companhias: Companhia[], busca: string): Companhia[] {
  const q = busca.trim().toUpperCase()
  if (!q) return companhias
  return companhias.filter((c) =>
    [
      c.nome.toUpperCase(),
      ...c.tickers,
      ...c.encerrados.map((p) => p.codigo),
      c.codigoDeclarado ?? '',
    ].some((nome) => nome.includes(q)),
  )
}

/**
 * NO VALUE ALWAYS GOES TO THE END, in both directions of the sort. Treating
 * absence as zero would put the companies missing the datum at the top of
 * "smallest first", as if they were the best at that indicator — the worst
 * possible outcome for a table that promises to say where every number
 * comes from.
 *
 * A MARKED NUMBER DOES NOT COMPETE EITHER. The 16,320% margin of a company with
 * R$ 659 thousand of revenue is arithmetic, not first place.
 */
export function ordenar(companhias: Companhia[], coluna: string, desc: boolean): Companhia[] {
  const valorDe = (c: Companhia) => {
    if (coluna === 'receita') return c.receita
    const { valor, alerta } = c.indicadores[coluna]
    return alerta ? null : valor
  }
  return [...companhias].sort((a, b) => {
    const x = valorDe(a)
    const y = valorDe(b)
    if (x === null && y === null) return 0
    if (x === null) return 1
    if (y === null) return -1
    return desc ? y - x : x - y
  })
}

const UMA_CASA = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const INTEIRO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

/**
 * An amount in the unit where it can be read. Everything in billions showed "0,0 bi"
 * in 38 of the 336 rows, from R$ 49 million of revenue to none at all, and those two
 * are not the same company.
 */
export function emReais(valor: number, g: Grandezas): string {
  // Compared after the rounding: 999.7 million is "1,0 bi", and not "1.000 mi".
  const aoMenos = (piso: number) => Math.abs(valor) >= piso * 0.9995
  if (aoMenos(1e9)) return `${UMA_CASA.format(valor / 1e9)} ${g.bilhoes}`
  if (aoMenos(1e7)) return `${INTEIRO.format(valor / 1e6)} ${g.milhoes}`
  if (aoMenos(1e6)) return `${UMA_CASA.format(valor / 1e6)} ${g.milhoes}`
  if (aoMenos(1e3)) return `${INTEIRO.format(valor / 1e3)} ${g.milhares}`
  return INTEIRO.format(valor)
}

/** 2025-12-31 → 31/12/2025. By hand: `Date` would read it in UTC and lose a day. */
const dia = (iso: string) => iso.split('-').reverse().join('/')

const preencher = (molde: string, partes: Record<string, string>) =>
  molde.replace(/\{(\w+)\}/g, (_, nome: string) => partes[nome] ?? '')

/** The same date once: "YBRA3 YBRA4 até 24/01/2025", and not two sentences. */
function porData(papeis: Papel[], molde: string) {
  const datas = [...new Set(papeis.map((p) => p.em))]
  return datas.map((em) =>
    preencher(molde, {
      codigos: papeis
        .filter((p) => p.em === em)
        .map((p) => p.codigo)
        .join(' '),
      data: dia(em),
    }),
  )
}

/**
 * WHAT MAKES THIS ROW DIFFERENT FROM THE OTHERS, written on the row. A number from
 * another fiscal year, or from the parent company alone, is right and is not
 * comparable with the one on the next line — and a warning in a tooltip does not
 * exist on a phone.
 */
export function avisosDe(c: Companhia, a: Avisos, exercicioComum: string): string[] {
  const avisos: string[] = []
  if (c.exercicio !== exercicioComum) {
    avisos.push(preencher(a.exercicio, { data: dia(c.exercicio) }))
  }
  if (c.base === 'individual') avisos.push(a.individual)
  if (c.escala === 'corrigida') avisos.push(a.escalaCorrigida)
  if (c.escala === 'indefinida') avisos.push(a.escalaIndefinida)
  if (c.codigoDeclarado === '') avisos.push(a.semCodigo)
  else if (c.codigoDeclarado) {
    avisos.push(preencher(a.codigoDeclarado, { codigo: c.codigoDeclarado }))
  }
  if (c.mercado) avisos.push(preencher(a.mercado, { mercado: c.mercado.toLowerCase() }))
  avisos.push(...porData(c.encerrados, a.encerrado), ...porData(c.fimIgnorado, a.fimIgnorado))
  if (c.registroCanceladoEm) {
    avisos.push(preencher(a.registroCancelado, { data: dia(c.registroCanceladoEm) }))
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
