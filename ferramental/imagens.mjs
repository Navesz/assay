/**
 * The two icons of the manifest, GENERATED FROM THE MARK ITSELF.
 *
 * Why it exists. They came ready-made out of rebar's generator, in rebar's color and with
 * a letter "A" where the drawing should be. When assay's palette was settled they stayed
 * orange. Without a generator in here, "update the mark" would mean opening an image
 * editor — and what takes an editor to open does not get updated.
 *
 * THE DRAWING IS NOT REWRITTEN HERE. This file READS `public/marca.svg` and
 * rasterizes what is there: the body rectangle, the slit polygon that is
 * subtracted from it, and the layer strokes with their weights and opacities.
 * Retyping the paths in JavaScript would put the mark in two places — and the day
 * one of the two changed, the favicon and the phone icon would show different
 * drawings with nothing failing.
 *
 * What it does NOT do: it is not an SVG renderer. It understands the exact subset
 * the mark uses and BLOWS UP on anything else — a `<circle>`, a curve, a second
 * `<g>`. Blowing up is the right behavior: the alternative is drawing half of it
 * and writing a PNG nobody checked.
 *
 * The pictures with words in them, the card of a shared link and the ones in the README,
 * need the fonts of the page and are taken by a browser: `ferramental/vitrine.mjs`.
 *
 *   node ferramental/imagens.mjs            writes the two icons
 *   node ferramental/imagens.mjs --provar   shows what was read from the SVG
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { escreverPng } from './png.mjs'

const RAIZ = fileURLToPath(new URL('..', import.meta.url))

// ── the SVG read, not retyped ─────────────────────────────────────────────

const exigir = (condicao, mensagem) => {
  if (!condicao) throw new Error(`marca.svg: ${mensagem}`)
}

const atributo = (tag, nome) => {
  const casou = tag.match(new RegExp(`\\b${nome}="([^"]*)"`))
  return casou ? casou[1] : null
}

/** The points of a `d` made only of M, L and Z — all the mark ever uses. */
function pontos(d) {
  exigir(/^[ MLZ0-9.-]+$/i.test(d), `caminho fora do subconjunto M/L/Z: ${d}`)
  const numeros = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []
  exigir(numeros.length % 2 === 0 && numeros.length >= 4, `caminho com coordenada ímpar: ${d}`)
  const saida = []
  for (let i = 0; i < numeros.length; i += 2) saida.push([numeros[i], numeros[i + 1]])
  return saida
}

export function lerMarca(svg) {
  const caixa = atributo(svg, 'viewBox')
  exigir(caixa === '0 0 100 100', `viewBox inesperada: ${caixa}`)

  const bloco = svg.match(/<mask[^>]*>([\s\S]*?)<\/mask>/)
  exigir(bloco, 'não achei o <mask> da fenda')
  const fenda = bloco[1].match(/<path[^>]*\/>/g) ?? []
  exigir(fenda.length === 1, `esperava 1 caminho dentro do <mask>, achei ${fenda.length}`)

  const corpo = (svg.match(/<rect[^>]*mask="[^"]*"[^>]*\/>/g) ?? [])[0]
  exigir(corpo, 'não achei o <rect> do corpo (o que usa a máscara)')

  const grupo = svg.match(/<g[^>]*stroke=[\s\S]*?<\/g>/)
  exigir(grupo, 'não achei o <g> das camadas')
  const tracos = (grupo[0].match(/<path[^>]*\/>/g) ?? []).map((tag) => ({
    pontos: pontos(atributo(tag, 'd')),
    largura: Number(atributo(tag, 'stroke-width')),
    opacidade: Number(atributo(tag, 'opacity') ?? '1'),
  }))
  exigir(tracos.length >= 1, 'nenhuma camada dentro do <g>')
  for (const t of tracos) {
    exigir(t.pontos.length === 2, 'camada que não é um segmento de dois pontos')
    exigir(t.largura > 0, 'camada sem stroke-width')
  }

  return {
    corpo: {
      x: Number(atributo(corpo, 'x')),
      y: Number(atributo(corpo, 'y')),
      largura: Number(atributo(corpo, 'width')),
      altura: Number(atributo(corpo, 'height')),
      raio: Number(atributo(corpo, 'rx')),
    },
    fenda: pontos(atributo(fenda[0], 'd')),
    tracos,
  }
}

// ── geometry ──────────────────────────────────────────────────────────────

function dentroDoRetangulo(px, py, r) {
  const x1 = r.x + r.raio
  const x2 = r.x + r.largura - r.raio
  const y1 = r.y + r.raio
  const y2 = r.y + r.altura - r.raio
  if (px < r.x || px > r.x + r.largura || py < r.y || py > r.y + r.altura) return false
  // Outside the four corners it is a plain rectangle; inside them the circle rules.
  const cx = px < x1 ? x1 : px > x2 ? x2 : px
  const cy = py < y1 ? y1 : py > y2 ? y2 : py
  if (cx === px || cy === py) return true
  return (px - cx) ** 2 + (py - cy) ** 2 <= r.raio ** 2
}

/** A ray to the right, counting crossings. */
function dentroDoPoligono(px, py, vertices) {
  let dentro = false
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const [xi, yi] = vertices[i]
    const [xj, yj] = vertices[j]
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) dentro = !dentro
  }
  return dentro
}

/** Round-capped segment: distance from the point to the segment ≤ half the width. */
function dentroDaCapsula(px, py, [[ax, ay], [bx, by]], largura) {
  const dx = bx - ax
  const dy = by - ay
  const comprimento = dx * dx + dy * dy
  let t = comprimento === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / comprimento
  t = t < 0 ? 0 : t > 1 ? 1 : t
  const qx = ax + t * dx
  const qy = ay + t * dy
  return (px - qx) ** 2 + (py - qy) ** 2 <= (largura / 2) ** 2
}

const AMOSTRAS = 4 // 4×4 per pixel: the slit is diagonal, and an unsmoothed diagonal is a sawblade

/**
 * Paints the mark into an already existing RGB buffer, `tamanho` pixels a side.
 *
 * The strokes are composited over whatever is already underneath them —
 * `alfa + t.opacidade * (1 - alfa)` in the sampling loop — and that is what
 * reproduces the layer opacities the SVG declares. It is done inline, on
 * purpose: there is one blend in this file and giving it a name would be a name
 * to keep in step with nothing.
 *
 * The numbers are NOT repeated here any more. This block used to quote them, and
 * they went stale the day `public/marca.svg` was adjusted — the comment said
 * 0.9 / 0.5 / 0.28 while the file it reads said 0.95 / 0.62 / 0.4. A measurement
 * copied out of the source it describes is a measurement that will disagree with
 * it; `--provar` prints the live ones.
 */
export function pintarMarca(rgb, larguraDaTela, marca, { x0, y0, tamanho, tinta }) {
  const escala = tamanho / 100
  for (let y = 0; y < tamanho; y++) {
    for (let x = 0; x < tamanho; x++) {
      let r = 0
      let g = 0
      let b = 0
      let cobriu = 0
      for (let sy = 0; sy < AMOSTRAS; sy++) {
        for (let sx = 0; sx < AMOSTRAS; sx++) {
          const ux = (x + (sx + 0.5) / AMOSTRAS) / escala
          const uy = (y + (sy + 0.5) / AMOSTRAS) / escala
          let alfa = 0
          if (dentroDoRetangulo(ux, uy, marca.corpo) && !dentroDoPoligono(ux, uy, marca.fenda))
            alfa = 1
          for (const t of marca.tracos)
            if (dentroDaCapsula(ux, uy, t.pontos, t.largura)) alfa = alfa + t.opacidade * (1 - alfa)
          if (alfa > 0) {
            r += tinta[0] * alfa
            g += tinta[1] * alfa
            b += tinta[2] * alfa
            cobriu += alfa
          }
        }
      }
      const total = AMOSTRAS * AMOSTRAS
      if (cobriu === 0) continue
      const i = ((y0 + y) * larguraDaTela + (x0 + x)) * 3
      const peso = cobriu / total
      const mediaR = r / cobriu
      const mediaG = g / cobriu
      const mediaB = b / cobriu
      rgb[i] = Math.round(rgb[i] * (1 - peso) + mediaR * peso)
      rgb[i + 1] = Math.round(rgb[i + 1] * (1 - peso) + mediaG * peso)
      rgb[i + 2] = Math.round(rgb[i + 2] * (1 - peso) + mediaB * peso)
    }
  }
}

// ── the icons ─────────────────────────────────────────────────────────────

const hexParaRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function icone(marca, tamanho, { tinta, fundo }) {
  const rgb = Buffer.alloc(tamanho * tamanho * 3)
  for (let i = 0; i < rgb.length; i++) rgb[i] = fundo[i % 3]
  pintarMarca(rgb, tamanho, marca, { x0: 0, y0: 0, tamanho, tinta })
  return escreverPng(tamanho, tamanho, rgb)
}

function main() {
  const marca = lerMarca(readFileSync(join(RAIZ, 'public', 'marca.svg'), 'utf8'))

  if (process.argv.includes('--provar')) {
    console.log('lido de public/marca.svg:')
    console.log(`  corpo   ${JSON.stringify(marca.corpo)}`)
    console.log(`  fenda   ${marca.fenda.length} vértices`)
    console.log(`  camadas ${marca.tracos.map((t) => `${t.largura}@${t.opacidade}`).join(' ')}`)
    return
  }

  const { cores } = JSON.parse(readFileSync(join(RAIZ, 'conteudo', 'site.json'), 'utf8')).meta
  const [tinta, fundo] = [cores.tema, cores.fundo].map(hexParaRgb)
  for (const tamanho of [192, 512]) {
    const bytes = icone(marca, tamanho, { tinta, fundo })
    writeFileSync(join(RAIZ, 'public', `icone-${tamanho}.png`), bytes)
    console.log(`public/icone-${tamanho}.png · ${(bytes.length / 1024).toFixed(1)} KB`)
  }
}

// Only when called by name: whoever imports the drawing does not want the files rewritten.
if (process.argv[1] === fileURLToPath(import.meta.url)) main()
