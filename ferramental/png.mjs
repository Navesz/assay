// PNG, WRITTEN AND READ WITH NOTHING BUT WHAT SHIPS IN NODE. The icons are drawn here, in
// `imagens.mjs`; the pictures of the page are taken by Chrome, in `vitrine.mjs`, and what it
// hands over is a PNG that has to be opened to become a frame of a GIF.

import { deflateSync, inflateSync } from 'node:zlib'

const ASSINATURA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const TABELA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

const crc32 = (buf) => {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = TABELA_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pedaco(tipo, dados) {
  const corpo = Buffer.concat([Buffer.from(tipo, 'latin1'), dados])
  const tamanho = Buffer.alloc(4)
  tamanho.writeUInt32BE(dados.length, 0)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(corpo), 0)
  return Buffer.concat([tamanho, corpo, crc])
}

/**
 * A PNG out of 8-bit samples: RGB, or one index per pixel when there is a `paleta` of
 * `[r, g, b]`. `texto` goes in a chunk of its own, where no viewer shows it and
 * `lacre.mjs` reads it.
 */
export function escreverPng(largura, altura, amostras, { paleta, texto } = {}) {
  const canais = paleta ? 1 : 3
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(largura, 0)
  ihdr.writeUInt32BE(altura, 4)
  ihdr[8] = 8
  ihdr[9] = paleta ? 3 : 2
  const passo = largura * canais
  const linhas = Buffer.alloc(altura * (1 + passo))
  const origem = Buffer.from(amostras.buffer, amostras.byteOffset, amostras.byteLength)
  for (let y = 0; y < altura; y++) {
    origem.copy(linhas, y * (1 + passo) + 1, y * passo, (y + 1) * passo)
  }
  return Buffer.concat([
    ASSINATURA,
    pedaco('IHDR', ihdr),
    ...(texto ? [pedaco('tEXt', Buffer.from(`Comment\0${texto}`, 'latin1'))] : []),
    ...(paleta ? [pedaco('PLTE', Buffer.from(paleta.flat()))] : []),
    pedaco('IDAT', deflateSync(linhas, { level: 9 })),
    pedaco('IEND', Buffer.alloc(0)),
  ])
}

const paeth = (a, b, c) => {
  const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)]
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/**
 * `{ largura, altura, cores }`, one 0xRRGGBB per pixel. It reads what a screenshot is, 8 bits
 * of RGB or RGBA with no interlacing, and refuses anything else instead of guessing it.
 */
export function lerPng(bytes) {
  if (!bytes.subarray(0, 8).equals(ASSINATURA)) throw new Error('png: não é um PNG')
  let [largura, altura, canais] = [0, 0, 0]
  const partes = []
  for (let i = 8; i < bytes.length;) {
    const tamanho = bytes.readUInt32BE(i)
    const tipo = bytes.toString('latin1', i + 4, i + 8)
    const dados = bytes.subarray(i + 8, i + 8 + tamanho)
    if (tipo === 'IHDR') {
      largura = dados.readUInt32BE(0)
      altura = dados.readUInt32BE(4)
      canais = { 2: 3, 6: 4 }[dados[9]]
      if (dados[8] !== 8 || !canais || dados[12] !== 0) {
        throw new Error(`png: ${dados[8]} bits, tipo ${dados[9]}, entrelaçado ${dados[12]}`)
      }
    }
    if (tipo === 'IDAT') partes.push(dados)
    i += 12 + tamanho
  }
  const cru = inflateSync(Buffer.concat(partes))
  const passo = largura * canais
  const cores = new Uint32Array(largura * altura)
  let acima = new Uint8Array(passo)
  for (let y = 0; y < altura; y++) {
    const inicio = y * (passo + 1)
    const filtro = cru[inicio]
    const linha = new Uint8Array(cru.buffer, cru.byteOffset + inicio + 1, passo)
    for (let x = 0; x < passo; x++) {
      const a = x >= canais ? linha[x - canais] : 0
      const b = acima[x]
      const c = x >= canais ? acima[x - canais] : 0
      linha[x] += [0, a, b, (a + b) >> 1, paeth(a, b, c)][filtro]
    }
    for (let x = 0; x < largura; x++) {
      const i = x * canais
      cores[y * largura + x] = (linha[i] << 16) | (linha[i + 1] << 8) | linha[i + 2]
    }
    acima = linha
  }
  return { largura, altura, cores }
}
