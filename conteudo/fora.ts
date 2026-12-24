/**
 * WHO FILED AND IS NOT IN THE TABLE, for what runs in the build. It is apart from
 * `dados.ts` because that one goes to the browser: imported from there, these names were
 * downloaded by every visitor, inside the JavaScript, to show how many they are.
 */
import dados from './fora.json'

export type DeFora = {
  cnpj: string
  nome: string
  /** Every trading code in its registration form: how somebody looks it up. */
  codigos: string[]
  exercicio: string
  motivo: string
  detalhe: string | null
}

export const foraDoConjunto = dados.foraDoConjunto as DeFora[]
