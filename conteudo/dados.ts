/**
 * THE SET OF COMPANIES, typed, and nothing else: no text and no validator.
 *
 * It is apart from `indicadores.ts` because the table runs in the browser and that file
 * does not have to. Importing the rows from there carried along the two glossaries and
 * the whole schema, which is build-time code, into what the visitor downloads.
 */
import dados from './empresas.json'

/** A number, or `null` with the reason. `alerta` marks one that is right and not comparable. */
export type Indicador = {
  valor: number | null
  motivo?: string
  alerta?: string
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
  lucro: number | null
  patrimonio: number | null
  ativoTotal: number | null
  indicadores: Record<string, Indicador>
}

export type DeFora = {
  cnpj: string
  nome: string
  exercicio: string
  motivo: string
  detalhe: string | null
}

const artefato = dados as {
  licenca: string
  fonte: string
  fonteUrl: string
  exercicio: string
  coletadoEm: string
  entregues: number
  empresas: Companhia[]
  foraDoConjunto: DeFora[]
}

export const companhias = artefato.empresas
export const foraDoConjunto = artefato.foraDoConjunto
export const procedencia = {
  licenca: artefato.licenca,
  fonteUrl: artefato.fonteUrl,
  exercicio: artefato.exercicio,
  coletadoEm: artefato.coletadoEm,
}
