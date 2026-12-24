// THE TEXT CAN BE READ, by the number and not by eye. The faintest gray of the page was
// 3.72:1, and it was on the lines that say where the numbers come from.
//
// Computed from the stylesheet and not from a screenshot: axe gives up on the contrast of
// what is under a gradient, and there is one over the table on a narrow screen.

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const CSS = readFileSync(join(RAIZ, 'app', 'globals.css'), 'utf8')
const PALETA = Object.fromEntries(
  [...CSS.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\s*;/g)].map(([, nome, cor]) => [nome, cor]),
)

/** The relative luminance of WCAG 2. */
function luminancia(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const canal = parseInt(hex.slice(i, i + 2), 16) / 255
    return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contraste = (a, b) => {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (escuro + 0.05)
}

test('the ruler measures what WCAG measures', () => {
  assert.equal(contraste('#000000', '#ffffff'), 21)
  assert.ok(contraste('#6b747e', '#16191d') < 4.5) // the gray that was there
})

test('every ink of the page is at 4.5:1 or more on every ground it is printed on', () => {
  for (const [fundos, tintas] of [
    [
      ['fundo', 'superficie'],
      ['tinta', 'tinta-media', 'tinta-suave', 'tinta-fraca', 'ensaio', 'baixa'],
    ],
    [['papel'], ['papel-tinta', 'papel-suave', 'papel-ensaio', 'papel-baixa']],
  ]) {
    for (const fundo of fundos) {
      for (const tinta of tintas) {
        assert.ok(PALETA[tinta] && PALETA[fundo], `--${tinta} or --${fundo} is gone`)
        const medido = contraste(PALETA[tinta], PALETA[fundo])
        assert.ok(medido >= 4.5, `--${tinta} on --${fundo} is ${medido.toFixed(2)}:1`)
      }
    }
  }
})
