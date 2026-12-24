/**
 * WHAT THE TABLE SHOWS AND IN WHICH ORDER, without the table. It is here, and not in
 * `components/companhias.tsx`, because Node runs a `.ts` and does not run a `.tsx`:
 * this way `testes/tabela.test.mjs` asks the same code the page uses.
 */
import type { Companhia, Indicador, Papel } from '@/conteudo/dados'
import type { Glossario } from '@/conteudo/glossario'

import { preencher, type Formatos } from './formatos.ts'

type Textos = Pick<Glossario, 'avisos' | 'mercados'>

/** Without accents and without case: nobody types the Í of RAÍZEN into a search box. */
const simples = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()

/** By name or by code. A code that stopped trading is still how somebody looks a company up. */
export function filtrar(companhias: Companhia[], busca: string): Companhia[] {
  const q = simples(busca.trim())
  if (!q) return companhias
  return companhias.filter((c) =>
    [c.nome, ...c.tickers, ...c.encerrados.map((p) => p.codigo), c.codigoDeclarado ?? ''].some(
      (nome) => simples(nome).includes(q),
    ),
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
  if (coluna === 'empresa') {
    const [a, b] = desc ? [-1, 1] : [1, -1]
    return [...companhias].sort((x, y) => (simples(x.nome) > simples(y.nome) ? a : b))
  }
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

/** The same date once: "YBRA3 YBRA4 até 24/01/2025", and not two sentences. */
function porData(papeis: Papel[], molde: string, f: Formatos) {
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
    avisos.push(preencher(a.exercicio, { data: f.data(c.exercicio) }))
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
  avisos.push(...porData(c.encerrados, a.encerrado, f), ...porData(c.fimIgnorado, a.fimIgnorado, f))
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
