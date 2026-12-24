'use client'

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'

import { companhias } from '@/conteudo/dados'
import { lerEndereco, type Registro } from '@/lib/recibo'

const escutar = (evento: 'hashchange' | 'resize') => (avisar: () => void) => {
  window.addEventListener(evento, avisar)
  return () => window.removeEventListener(evento, avisar)
}
const aoMudarEndereco = escutar('hashchange')
const aoMudarTamanho = escutar('resize')

/**
 * THE OPEN RECEIPT IS THE ADDRESS, and nowhere else. A state of its own next to it would
 * be two answers to "which receipt is open", and the Back button only changes one.
 *
 * `semCompanhia` is the code of an address that asks for the receipt of somebody who is not
 * in the table. Left unanswered, the example stayed on screen under the address of ITUB4.
 */
export function useReciboAberto(colunas: string[]) {
  const endereco = useSyncExternalStore(
    aoMudarEndereco,
    () => window.location.hash,
    () => '',
  )
  return useMemo(() => {
    const lido = lerEndereco(endereco, companhias, colunas)
    if (!lido?.companhia) return { aberto: null, semCompanhia: lido?.codigo ?? null }
    return { aberto: { companhia: lido.companhia, coluna: lido.coluna }, semCompanhia: null }
  }, [endereco, colunas])
}

/** Takes the receipt out of the address without leaving a step behind in the history. */
export function limparEndereco() {
  history.replaceState(history.state, '', location.pathname + location.search)
  // `replaceState` changes the address and tells nobody.
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/**
 * Whether the receipt has a column of its own next to the table, or opens over the page.
 * The stylesheet decides, in `.bancada`, and says so in a variable: the same width
 * written in the CSS and in the JavaScript would one day be two.
 */
export const useCabeAoLado = () =>
  useSyncExternalStore(
    aoMudarTamanho,
    () => getComputedStyle(document.documentElement).getPropertyValue('--recibo-ao-lado') === '1',
    () => true,
  )

type Registros = Record<string, Registro>

/**
 * THE LINES OF THE RECEIPTS, asked for only when somebody heads for a number. They are
 * 40 KB compressed that whoever came for the table never downloads. `import()` and not
 * `fetch`: the bundler knows the folder the site is in and gives the file a name that
 * changes with its content.
 */
export function useRegistros() {
  const [registros, setRegistros] = useState<Registros | null>(null)
  const [falhou, setFalhou] = useState(false)

  const pedir = useCallback(() => {
    import('@/conteudo/recibos.json').then(
      (m) => {
        setRegistros(m.default.recibos as Registros)
        setFalhou(false)
      },
      () => setFalhou(true),
    )
  }, [])

  return { registros, falhou, pedir }
}
