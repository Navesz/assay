// THE GLOSSARY, in the two languages, checked at load time against the set of companies.
//
// It follows the same design as `carregar.ts`: the JSON comes in through a
// validator that THROWS, and every page imports this file — so invalid
// content brings down the BUILD, not the page in production. A field missing
// here is an error that shows up in `npm run verificar`, not an `undefined`
// rendered for the visitor.
//
// THE LIST OF COMPANIES IS NOT VALIDATED FIELD BY FIELD, and the reason is the
// asymmetry between the two sources: the glossary is WRITTEN by hand and goes
// wrong through human carelessness, while `empresas.json` is DERIVED by
// `ferramental/derivar.mjs` out of the CVM and has already been through the
// filters over there. What is checked here is where the two halves can diverge
// without anybody seeing: an indicator with text and no number, a number with no
// explanation, or a blank whose reason nobody wrote down.

import bruto from './indicadores.json'
import brutoEmIngles from './en/indicadores.json'
import type { Idioma } from './carregar'
import { companhias } from './dados'
import { foraDoConjunto } from './fora'
import { conferirChaves, conferirTraducao, formaDoGlossario, type Glossario } from './glossario'

export type { Glossario }

export const glossarios: Record<Idioma, Glossario> = {
  pt: formaDoGlossario(bruto, 'indicadores'),
  en: formaDoGlossario(brutoEmIngles, 'en/indicadores'),
}

for (const [glossario, arquivo] of [
  [glossarios.pt, 'conteudo/indicadores.json'],
  [glossarios.en, 'conteudo/en/indicadores.json'],
] as const) {
  conferirChaves(glossario, companhias, foraDoConjunto, arquivo)
}
conferirTraducao(glossarios.pt, glossarios.en, 'conteudo/en/indicadores.json')
