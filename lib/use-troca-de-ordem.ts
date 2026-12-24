'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'

const DURACAO = 520
const CHEGA = 'cubic-bezier(0.22, 0.8, 0.24, 1)'
const CAI = 'cubic-bezier(0.5, 0, 0.9, 0.6)'

export const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The rows in sight, from top to bottom, and where each one is. The panel is at its top. */
function aVista(corpo: HTMLTableSectionElement, painel: Element) {
  const { bottom: fundo } = painel.getBoundingClientRect()
  const linhas = new Map<HTMLTableRowElement, number>()
  for (const linha of corpo.rows) {
    const { top } = linha.getBoundingClientRect()
    if (top >= fundo) break
    linhas.set(linha, top)
  }
  return { linhas, fundo }
}

/**
 * THE ROWS GO TO THEIR NEW PLACES, instead of being somewhere else in the next frame: who
 * was thrown out of the ranking is seen falling, and who was under it is seen going up.
 *
 * ONLY THE ROWS IN SIGHT MOVE, a dozen of the 336. The others are already in place under
 * the edge of the panel, where nobody is looking, and a phone does not animate two thousand
 * cells. The one that falls leaves by the bottom edge, and does not travel the fifteen
 * thousand pixels to where it ended up.
 *
 * `guardar` is called right before the state that changes the order; the movement starts
 * in the render that follows it, before the browser paints.
 */
export function useTrocaDeOrdem(corpo: RefObject<HTMLTableSectionElement | null>) {
  const antes = useRef<Map<HTMLTableRowElement, number> | null>(null)

  /** To the top, where the ranking is, and each row in sight learns its number. */
  const irAoTopo = () => {
    const painel = corpo.current?.closest('.painel-tabela')
    if (!corpo.current || !painel) return
    painel.scrollTop = 0
    let n = 0
    // `--n` is what makes the strokes go down the column one after the other.
    for (const linha of aVista(corpo.current, painel).linhas.keys()) {
      linha.style.setProperty('--n', String(n++))
    }
  }

  const guardar = () => {
    const painel = corpo.current?.closest('.painel-tabela')
    if (!corpo.current || !painel || semMovimento()) return
    antes.current = aVista(corpo.current, painel).linhas
  }

  useLayoutEffect(() => {
    const deOnde = antes.current
    const painel = corpo.current?.closest('.painel-tabela')
    antes.current = null
    if (!deOnde || !corpo.current || !painel) return
    const { linhas: agora, fundo } = aVista(corpo.current, painel)
    const mover = (linha: HTMLElement, de: number, ate: number, easing: string) =>
      linha.animate(
        [de, ate].map((y) => ({
          transform: `translateY(${y}px)`,
          // They cross each other, and a row with no background is two names in one line.
          backgroundColor: 'var(--fundo)',
        })),
        { duration: DURACAO, easing },
      )
    let chegando = 0
    for (const [linha, lugar] of agora) {
      const de = deOnde.get(linha)
      if (de === undefined) {
        // Over the ones already there: whoever is arriving is what there is to see.
        Object.assign(linha.style, { position: 'relative', zIndex: '1' })
        mover(linha, fundo + 24 * chegando++ - lugar, 0, CHEGA).onfinish = () => {
          Object.assign(linha.style, { position: '', zIndex: '' })
        }
      } else if (de !== lugar) mover(linha, de - lugar, 0, CHEGA)
    }
    for (const [linha, de] of deOnde) {
      if (agora.has(linha) || !linha.isConnected) continue
      const { top } = linha.getBoundingClientRect()
      mover(linha, de - top, fundo - top, CAI)
    }
  })

  return { irAoTopo, guardar }
}
