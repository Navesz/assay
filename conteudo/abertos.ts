/**
 * THE THREE FILES OF `/data/`, assembled at build time. Each route of `app/data/` only
 * hands one of them out.
 */
import { site } from './carregar'
import { companhias, entregues, procedencia } from './dados'
import bruto from './dicionario.json'
import { formaDoDicionario } from './dicionario'
import { foraDoConjunto } from './fora'
import { glossarios } from './indicadores'
import recibos from './recibos.json'
import { camposDe, emCsv, entregaDe, linhaDe, pacoteDe } from '@/lib/abertos'
import type { Registro } from '@/lib/recibo'

/**
 * THE VERSION OF THE SHAPE, and not of the data. A field that is added keeps it; one that
 * changes its name or its meaning, or goes away, makes it 2.
 */
const ESQUEMA = 1

const dicionario = formaDoDicionario(bruto, 'dicionario')
const registros = recibos.recibos as Record<string, Registro>
const { licenca, fonteUrl, exercicio, coletadoEm } = procedencia

const linhas = companhias.map((c) =>
  linhaDe(c, registros[c.cnpj], `${licenca}; ${dicionario.fonte}`),
)

export const pacote = pacoteDe(dicionario, camposDe(dicionario, glossarios), linhas, {
  pagina: site.meta.urlBase,
  fonteUrl,
  versao: coletadoEm,
})

export const csv = emCsv(linhas)

export const json = {
  esquema: ESQUEMA,
  licenca,
  licencaUrl: dicionario.licenca.url,
  fonte: dicionario.fonte,
  fonteUrl,
  pagina: site.meta.urlBase,
  dicionario: `${site.meta.urlBase}/data/datapackage.json`,
  exercicio,
  coletadoEm,
  entregues,
  empresas: companhias.map((c) => ({ ...c, entrega: entregaDe(registros[c.cnpj]) })),
  foraDoConjunto,
}
