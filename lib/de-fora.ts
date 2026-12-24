/**
 * WHO IS NOT IN THE TABLE, for whoever looked for one of them: ITUB4 is what a Brazilian
 * investor types first, and "no company matches" is not the answer. The answer is on this
 * same page, in the list of who was left out and why.
 *
 * IT IS READ FROM THERE, from the HTML that has already arrived. The three hundred and
 * fifty names are kept out of the JavaScript on purpose, and `testes/publicado.mjs` fails
 * when one goes in: they are in the page once, and this is the second use of that once.
 *
 * Only for the browser, and only after the page is there: an event or the address.
 */
import { acha } from './tabela.ts'

export type DeFora = { nome: string; codigos: string; titulo: string; lista: string }

/** The `id` of the list of one reason, in the page and in the links to it. */
export const idDaLista = (motivo: string) => `fora-${motivo}`

function todas(): DeFora[] {
  return [...document.querySelectorAll<HTMLElement>('[data-fora]')].flatMap((lista) =>
    [...lista.querySelectorAll('li')].map((li) => ({
      nome: li.firstChild?.textContent ?? '',
      codigos: li.querySelector('span')?.textContent ?? '',
      titulo: lista.dataset.fora ?? '',
      lista: lista.id,
    })),
  )
}

/** By name or by code, like the search of the table. One letter finds everybody. */
export const buscarDeFora = (busca: string): DeFora[] =>
  busca.trim().length < 2 ? [] : todas().filter((e) => acha(busca, [e.nome, e.codigos]))

/** The one with this trading code, or `null`. */
export const deForaPeloCodigo = (codigo: string): DeFora | null =>
  todas().find((e) => e.codigos.split(' ').includes(codigo)) ?? null
