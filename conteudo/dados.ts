/**
 * THE SET OF COMPANIES, typed, and nothing else: no text and no validator.
 *
 * It is apart from `indicadores.ts` because the table runs in the browser and that file
 * does not have to. Importing the rows from there carried along the two glossaries and
 * the whole schema, which is build-time code, into what the visitor downloads.
 */
import dados from './empresas.json'

/**
 * A number, or `null` with the reason.
 *
 * `alerta` marks one that is right and does not compete; `ressalva`, one that competes and
 * has a "but". `ingenuo` is what the plain formula gives with nothing checked, there only
 * when it is another number: struck out next to the `motivo` there is none, or next to the
 * right one, with the `correcao` that was made.
 */
export type Indicador = {
  valor: number | null
  ingenuo?: number
  motivo?: string
  correcao?: string
  alerta?: string
  ressalva?: string
  de?: string
  ate?: string
}

export type Papel = { codigo: string; em: string }

export type Companhia = {
  cnpj: string
  nome: string
  tickers: string[]
  codigoDeclarado: string | null
  encerrados: Papel[]
  fimIgnorado: Papel[]
  mercado: string | null
  registroCanceladoEm: string | null
  exercicio: string
  base: string
  escala: string
  receita: number | null
  /** The rest of the revenue's cell, when what was declared is not what is shown. */
  receitaRiscada?: Pick<Indicador, 'ingenuo' | 'motivo' | 'correcao'>
  lucro: number | null
  patrimonio: number | null
  ativoTotal: number | null
  indicadores: Record<string, Indicador>
}

const artefato = dados as {
  licenca: string
  fonte: string
  fonteUrl: string
  exercicio: string
  coletadoEm: string
  entregues: number
  empresas: Companhia[]
}

export const companhias = artefato.empresas
export const entregues = artefato.entregues
export const procedencia = {
  licenca: artefato.licenca,
  fonteUrl: artefato.fonteUrl,
  exercicio: artefato.exercicio,
  /** The collection that brought these numbers. One that finds nothing new writes nothing. */
  coletadoEm: artefato.coletadoEm,
  /** How many filed and are not in the table. Who they are is in `fora.ts`. */
  foraDoConjunto: entregues - companhias.length,
}
