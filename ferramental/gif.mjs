// AN ANIMATED GIF, WRITTEN BY HAND, because it is what a README plays without asking: GitHub
// gives it a pause button and leaves it stopped for whoever turned movement off, and any place
// the link is pasted into shows it. The alternatives were a program of 200 MB on the machine
// of whoever changes a number, and one more on the runner that does it on Mondays.
//
// Two halves: the 256 colors all the frames share, and the frames, each with only what
// changed since the one before.

/** The index of what did not change. A GIF has no other way of saying "leave it there". */
const IGUAL = 255

/**
 * UP TO 255 COLORS FOR A LIST OF IMAGES, `[[r, g, b], ...]`. The text on the page is a few inks
 * over a few grounds, and what is between them is the smoothing of the letters: some thousands
 * of colors, in a few straight lines. The box that is split is the one with the most error
 * in it, and not the one with the most pixels, or the dark ground would take them all.
 */
export function paletaDe(imagens, quantas = IGUAL) {
  const contagem = new Map()
  for (const cores of imagens) {
    for (const cor of cores) contagem.set(cor, (contagem.get(cor) ?? 0) + 1)
  }
  const pontos = [...contagem].map(([cor, n]) => ({
    rgb: [cor >> 16, (cor >> 8) & 255, cor & 255],
    n,
  }))
  const caixa = (dentro) => {
    const total = dentro.reduce((s, p) => s + p.n, 0)
    const eixos = [0, 1, 2].map((e) => {
      const media = dentro.reduce((s, p) => s + p.rgb[e] * p.n, 0) / total
      const erro = dentro.reduce((s, p) => s + (p.rgb[e] - media) ** 2 * p.n, 0)
      return { e, media, erro }
    })
    const pior = eixos.reduce((a, b) => (b.erro > a.erro ? b : a))
    return { dentro, eixos, pior, erro: eixos.reduce((s, x) => s + x.erro, 0) }
  }
  const caixas = [caixa(pontos)]
  while (caixas.length < quantas) {
    const i = caixas.reduce((m, c, n) => (c.erro > caixas[m].erro ? n : m), 0)
    const { dentro, pior, erro } = caixas[i]
    if (erro === 0) break // one color in each: nothing left to divide, and nothing lost
    const [a, b] = [[], []]
    for (const p of dentro) (p.rgb[pior.e] <= pior.media ? a : b).push(p)
    caixas.splice(i, 1, caixa(a), caixa(b))
  }
  return caixas.map(({ eixos }) => eixos.map(({ media }) => Math.round(media)))
}

/** Each pixel by the index of the nearest color. The same color is only looked for once. */
export function indexar(paleta) {
  const achadas = new Map()
  const maisPerto = (cor) => {
    const [r, g, b] = [cor >> 16, (cor >> 8) & 255, cor & 255]
    let [melhor, distancia] = [0, Infinity]
    for (let i = 0; i < paleta.length; i++) {
      const [pr, pg, pb] = paleta[i]
      const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2
      if (d < distancia) [melhor, distancia] = [i, d]
    }
    achadas.set(cor, melhor)
    return melhor
  }
  return (cores) => Uint8Array.from(cores, (cor) => achadas.get(cor) ?? maisPerto(cor))
}

/** The LZW of the GIF: codes of 9 to 12 bits, and a table that starts over when it is full. */
function comprimir(indices) {
  const [LIMPAR, FIM] = [256, 257]
  const saida = []
  let [acumulado, bits] = [0, 0]
  let [tabela, proximo, largura] = [new Map(), FIM + 1, 9]
  const emitir = (codigo) => {
    acumulado |= codigo << bits
    bits += largura
    while (bits >= 8) {
      saida.push(acumulado & 255)
      acumulado >>>= 8
      bits -= 8
    }
  }
  emitir(LIMPAR)
  let atual = indices[0]
  for (let i = 1; i < indices.length; i++) {
    const chave = (atual << 8) | indices[i]
    const conhecido = tabela.get(chave)
    if (conhecido !== undefined) {
      atual = conhecido
      continue
    }
    emitir(atual)
    if (proximo < 4096) {
      // The reader learns each code one step later than the writer: the width goes up when
      // the code that no longer fits is about to be used, and not when it is made.
      if (proximo === 1 << largura) largura++
      tabela.set(chave, proximo++)
    } else {
      emitir(LIMPAR)
      ;[tabela, proximo, largura] = [new Map(), FIM + 1, 9]
    }
    atual = indices[i]
  }
  emitir(atual)
  // The reader has just learned one more, that was never written down here.
  if (proximo === 1 << largura && largura < 12) largura++
  emitir(FIM)
  if (bits > 0) saida.push(acumulado & 255)
  return Buffer.from(saida)
}

/** Any amount of bytes in pieces of up to 255, each with its size in front, and a zero. */
function emBlocos(bytes) {
  const partes = []
  for (let i = 0; i < bytes.length; i += 255) {
    const parte = bytes.subarray(i, i + 255)
    partes.push(Buffer.from([parte.length]), parte)
  }
  return Buffer.concat([...partes, Buffer.from([0])])
}

const u16 = (n) => [n & 255, n >> 8]

/** The smallest rectangle with everything that changed, or `null`. */
function mudanca(antes, agora, largura, altura) {
  let [x0, y0, x1, y1] = [largura, altura, -1, -1]
  for (let y = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++) {
      if (antes[y * largura + x] === agora[y * largura + x]) continue
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = y
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

/**
 * The file. `quadros` is `[{ indices, ms }]`, all of the same size, and it plays forever.
 * Two frames that are the same become one that lasts for both: the time is in hundredths of
 * a second, and the remainder of each goes to the next one, so that the whole takes what
 * it should.
 */
export function escreverGif({ largura, altura, paleta, quadros, texto }) {
  if (paleta.length > IGUAL) throw new Error(`gif: ${paleta.length} cores, e cabem ${IGUAL}`)
  const cores = Buffer.alloc(256 * 3)
  paleta.flat().forEach((v, i) => (cores[i] = v))
  const partes = [
    Buffer.from('GIF89a', 'latin1'),
    Buffer.from([...u16(largura), ...u16(altura), 0xf7, 0, 0]),
    cores,
    Buffer.from([0x21, 0xff, 11]),
    Buffer.from('NETSCAPE2.0', 'latin1'),
    Buffer.from([3, 1, 0, 0, 0]),
    Buffer.from([0x21, 0xfe]),
    emBlocos(Buffer.from(texto ?? '', 'latin1')),
  ]
  const desenhados = []
  let antes = null
  for (const { indices, ms } of quadros) {
    const onde = antes
      ? mudanca(antes, indices, largura, altura)
      : { x: 0, y: 0, w: largura, h: altura }
    if (onde) desenhados.push({ onde, antes, indices, ms })
    else desenhados.at(-1).ms += ms
    antes = indices
  }
  let resto = 0
  for (const { onde, antes: anterior, indices, ms } of desenhados) {
    const { x, y, w, h } = onde
    const pixels = new Uint8Array(w * h)
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const p = (y + j) * largura + x + i
        pixels[j * w + i] = anterior && anterior[p] === indices[p] ? IGUAL : indices[p]
      }
    }
    const centesimos = Math.round((ms + resto) / 10)
    resto += ms - centesimos * 10
    partes.push(
      // The frame before stays where it is, and the index 255 lets it be seen.
      Buffer.from([0x21, 0xf9, 4, 0b0000_0101, ...u16(centesimos), IGUAL, 0]),
      Buffer.from([0x2c, ...u16(x), ...u16(y), ...u16(w), ...u16(h), 0, 8]),
      emBlocos(comprimir(pixels)),
    )
  }
  return Buffer.concat([...partes, Buffer.from([0x3b])])
}
