// THE TWO FORMATS WRITTEN BY HAND, read back by something else: a reader of GIF that is here
// and nowhere in the project, and rows of PNG filtered one by one. A file that only the one
// who wrote it can read is not a file.

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { deflateSync } from 'node:zlib'

import { escreverGif, indexar, paletaDe } from '../ferramental/gif.mjs'
import { escreverPng, lerPng } from '../ferramental/png.mjs'

// ── reading a GIF ─────────────────────────────────────────────────────────

function descomprimir(bytes, quantos) {
  const [LIMPAR, FIM] = [256, 257]
  const saida = []
  let [bit, largura, tabela, antes] = [0, 9, [], null]
  const limpar = () => {
    tabela = Array.from({ length: 258 }, (_, i) => (i < 256 ? [i] : []))
    ;[largura, antes] = [9, null]
  }
  for (;;) {
    let codigo = 0
    assert.ok(bit + largura <= bytes.length * 8, 'the file ends before saying that it ended')
    for (let i = 0; i < largura; i++, bit++) codigo |= ((bytes[bit >> 3] >> (bit & 7)) & 1) << i
    if (codigo === LIMPAR) limpar()
    else if (codigo === FIM) break
    else {
      const trecho = tabela[codigo] ?? [...antes, antes[0]]
      saida.push(...trecho)
      if (antes && tabela.length < 4096) tabela.push([...antes, trecho[0]])
      if (tabela.length === 1 << largura && largura < 12) largura++
      antes = trecho
    }
  }
  assert.equal(saida.length, quantos)
  return saida
}

/** Every frame as it is on the screen, in 0xRRGGBB, with how long it stays. */
function lerGif(b) {
  assert.equal(b.toString('latin1', 0, 6), 'GIF89a')
  const [largura, altura] = [b.readUInt16LE(6), b.readUInt16LE(8)]
  const cor = (i) => b.readUIntBE(13 + i * 3, 3)
  const tela = new Uint32Array(largura * altura)
  const quadros = []
  let [i, controle, comentario, voltas] = [13 + 256 * 3, null, '', null]
  const blocos = () => {
    const partes = []
    for (; b[i]; i += 1 + b[i]) partes.push(b.subarray(i + 1, i + 1 + b[i]))
    i++
    return Buffer.concat(partes)
  }
  while (b[i] !== 0x3b) {
    if (b[i] === 0x21) {
      const tipo = b[i + 1]
      i += 2
      const dados = blocos()
      if (tipo === 0xf9) controle = { ms: dados.readUInt16LE(1) * 10, vazado: dados[3] }
      if (tipo === 0xfe) comentario = dados.toString('latin1')
      if (tipo === 0xff) voltas = dados.readUInt16LE(12)
      continue
    }
    assert.equal(b[i], 0x2c)
    const [x, y, w, h] = [1, 3, 5, 7].map((d) => b.readUInt16LE(i + d))
    i += 11
    descomprimir(blocos(), w * h).forEach((indice, n) => {
      if (indice === controle.vazado) return
      tela[(y + Math.floor(n / w)) * largura + x + (n % w)] = cor(indice)
    })
    quadros.push({ ms: controle.ms, cores: [...tela], area: w * h })
  }
  return { largura, altura, quadros, comentario, voltas }
}

// ── the GIF ───────────────────────────────────────────────────────────────

const [largura, altura] = [120, 90]
const desenhar = (f) =>
  Uint32Array.from({ length: largura * altura }, (_, i) => f(i % largura, Math.floor(i / largura)))
const gravar = (imagens, tempos, texto) => {
  const paleta = paletaDe(imagens)
  const indices = indexar(paleta)
  const quadros = imagens.map((cores, i) => ({ indices: indices(cores), ms: tempos[i] }))
  return lerGif(escreverGif({ largura, altura, paleta, quadros, texto }))
}

test('what goes in comes out, pixel by pixel, also past the size of the table', () => {
  // Noise in 200 colors: nothing repeats, and the table of 4096 codes fills up many times.
  let semente = 7
  const cores = Array.from({ length: 200 }, (_, i) => (i << 16) | (((i * 7) % 256) << 8) | 40)
  const ruido = () =>
    desenhar(() => cores[(semente = (semente * 1103515245 + 12345) % 2 ** 31) % 200])
  const imagens = [ruido(), ruido()]
  const { quadros, comentario, voltas } = gravar(imagens, [80, 120], 'assay:de teste')
  assert.equal(quadros.length, 2)
  imagens.forEach((cores_, i) => assert.deepEqual(quadros[i].cores, [...cores_]))
  assert.equal(comentario, 'assay:de teste')
  assert.equal(voltas, 0) // without end
})

test('a file of every length ends where it should', () => {
  // The last code can be the one that asks for one more bit, and the end goes after it.
  for (let n = 1; n <= 700; n++) {
    const indices = Uint8Array.from({ length: n }, (_, i) => (i * i) % 251)
    const paleta = Array.from({ length: 251 }, (_, i) => [i, 0, 0])
    const gif = escreverGif({ largura: n, altura: 1, paleta, quadros: [{ indices, ms: 40 }] })
    assert.deepEqual(
      lerGif(gif).quadros[0].cores.map((cor) => cor >> 16),
      [...indices],
    )
  }
})

test('only what changed is written, and two equal frames are one', () => {
  const [fundo, tinta] = [0x0f1113, 0xeef1f4]
  const bola = (cx) => desenhar((x, y) => ((x - cx) ** 2 + (y - 40) ** 2 < 25 ? tinta : fundo))
  const { quadros } = gravar([bola(20), bola(20), bola(30)], [40, 40, 40])
  assert.deepEqual(
    quadros.map((q) => q.ms),
    [80, 40],
  )
  assert.deepEqual(quadros[1].cores, [...bola(30)])
  assert.ok(quadros[1].area < 300, `${quadros[1].area} pixels for a ball`)
})

test('the time that does not fit in a hundredth goes to the next frame', () => {
  const imagens = [1, 2, 3, 4].map((cor) => desenhar(() => cor))
  const { quadros } = gravar(imagens, [44, 44, 44, 48])
  assert.equal(
    quadros.reduce((s, q) => s + q.ms, 0),
    180,
  )
})

test('up to 255 colors none is lost, and from there on each one goes to its neighbour', () => {
  const poucas = desenhar((x, y) => ((x % 17) << 16) | ((y % 15) << 8))
  assert.equal(paletaDe([poucas]).length, 255)
  assert.deepEqual(gravar([poucas], [40]).quadros[0].cores, [...poucas])
  // A flat ground with a gradient on it: the ground stays exact, the gradient within a step.
  const muitas = desenhar((x, y) => (y < 60 ? 0x0f1113 : ((x * 2) << 16) | ((y * 2) << 8) | 90))
  const { cores } = gravar([muitas], [40]).quadros[0]
  assert.equal(cores[0], 0x0f1113)
  const longe = (a, b) =>
    Math.max(...[16, 8, 0].map((n) => Math.abs(((a >> n) & 255) - ((b >> n) & 255))))
  assert.ok(Math.max(...cores.map((cor, i) => longe(cor, muitas[i]))) <= 12)
})

test('more colors than there is room for are refused, and not cut', () => {
  const paleta = Array.from({ length: 256 }, (_, i) => [i, i, i])
  assert.throws(() => escreverGif({ largura: 1, altura: 1, paleta, quadros: [] }), /256 cores/)
})

// ── the PNG ───────────────────────────────────────────────────────────────

test('a PNG written here is read here, and says what it is', () => {
  const rgb = Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  const png = escreverPng(3, 2, rgb, { texto: 'assay:oi' })
  assert.deepEqual(
    [...lerPng(png).cores],
    [0xff0000, 0x00ff00, 0x0000ff, 0x010203, 0x040506, 0x070809],
  )
  assert.ok(png.includes('Comment\0assay:oi'))
})

test('the five filters a screenshot may come with', () => {
  const [w, h, canais] = [7, 10, 4]
  const cru = Uint8Array.from({ length: w * h * canais }, (_, i) => (i * i * 31 + i) % 256)
  const linhas = Buffer.alloc(h * (1 + w * canais))
  const em = (x, y) => (x < 0 || y < 0 ? 0 : cru[y * w * canais + x])
  for (let y = 0; y < h; y++) {
    const filtro = y % 5
    linhas[y * (1 + w * canais)] = filtro
    for (let x = 0; x < w * canais; x++) {
      const [a, b, c] = [em(x - canais, y), em(x, y - 1), em(x - canais, y - 1)]
      // As the specification writes it, and not as `lerPng` does.
      const p = a + b - c
      const perto = [a, b, c].reduce((m, v) => (Math.abs(p - v) < Math.abs(p - m) ? v : m))
      const previsto = [0, a, b, Math.floor((a + b) / 2), perto][filtro]
      linhas[y * (1 + w * canais) + 1 + x] = em(x, y) - previsto
    }
  }
  // The same file as the writer's, with these rows and four channels in place of its own.
  const modelo = escreverPng(w, h, Buffer.alloc(w * h * 3))
  const ihdr = Buffer.from(modelo.subarray(8, 33))
  ihdr[17] = 6
  const idat = deflateSync(linhas)
  const tamanho = Buffer.alloc(4)
  tamanho.writeUInt32BE(idat.length)
  const png = Buffer.concat([
    modelo.subarray(0, 8),
    ihdr,
    tamanho,
    Buffer.from('IDAT'),
    idat,
    Buffer.alloc(4),
    modelo.subarray(-12),
  ])
  const { largura: l, altura: a, cores } = lerPng(png)
  assert.deepEqual([l, a], [w, h])
  cores.forEach((cor, n) => {
    const [r, g, b] = cru.subarray(n * canais)
    assert.equal(cor, (r << 16) | (g << 8) | b, `pixel ${n}`)
  })
})

test('what it does not read it refuses', () => {
  assert.throws(() => lerPng(Buffer.from('GIF89a, e não um PNG')), /não é um PNG/)
  const paleta = escreverPng(1, 1, Buffer.from([0]), { paleta: [[1, 2, 3]] })
  assert.throws(() => lerPng(paleta), /tipo 3/)
})
