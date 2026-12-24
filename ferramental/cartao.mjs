// THE CARD OF A SHARED LINK, as the HTML that `vitrine.mjs` photographs. It is the only thing
// most people ever see of this site: 1200×630, shown at the width of a thumb in a chat.
//
// ONE NUMBER, STRUCK OUT, and not the ranking it comes from. The first version had the five
// first places, and at 360px they were five gray lines. What survives that size is a number
// as wide as the card with a stroke through it, and the sentence that says why it matters.
//
// It is the page's own paper: `vitrine.mjs` puts this inside the built page, and the fonts and
// the colors are the ones that are there. No color is written here.

import { formatosDe } from '../lib/formatos.ts'
import { cartao } from '../lib/tabela.ts'

const ESTILO = `
  * { box-sizing: border-box; }
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; font-family: var(--font-sans); }
  .cartao { position: relative; display: flex; flex-direction: column; height: 100%; padding: 54px 64px 56px; }
  .rotulo { color: var(--tinta-suave); font-size: 36px; line-height: 1.2; letter-spacing: -0.01em; }
  /* The size is given by \`caber\`, in vitrine.mjs: the number of tomorrow has other digits. */
  .numero { margin: auto 0; line-height: 0.8; font-weight: 600; letter-spacing: -0.055em; white-space: nowrap; }
  .numero span { position: relative; display: inline-block; font-variant-numeric: tabular-nums; }
  .numero span::after {
    content: ''; position: absolute; inset: 48% -0.045em auto -0.015em; height: 0.075em; background: var(--baixa);
  }
  .frases { font-size: 52px; line-height: 1.16; font-weight: 600; letter-spacing: -0.03em; }
  .frases p { margin: 0; }
  .titulo { max-width: 15em; font-size: 92px; line-height: 1.04; }
  .assinatura { position: absolute; right: 64px; bottom: 60px; display: flex; align-items: center; gap: 16px;
    font-size: 40px; line-height: 1; font-weight: 600; letter-spacing: -0.02em; }
  .assinatura svg { width: 52px; height: 52px; }
`

const escapar = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/**
 * `marca` is `public/marca.svg`, the file and not a copy of the drawing. When the data gives
 * no headline there is no number to strike out, and the card is the title of the page.
 */
export function cartaoEmHtml({ empresas, glossario, site, marca }) {
  const { nome } = site.identidade
  const dito = cartao(empresas, glossario, formatosDe(site.meta.idioma, glossario.grandezas))
  const desenho = marca.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ')
  const miolo = dito
    ? `<p class="rotulo">${escapar(dito.rotulo)}</p>
       <p class="numero"><span>${escapar(dito.numero)}</span></p>
       <div class="frases">${dito.frases.map((frase) => `<p>${escapar(frase)}</p>`).join('')}</div>`
    : `<p class="frases titulo">${escapar(site.home.titulo)}</p>`
  return `<style>${ESTILO}</style>
    <div class="cartao">${miolo}<p class="assinatura">${desenho}${escapar(nome)}</p></div>`
}
