#!/usr/bin/env node
// THE SHOP WINDOW: the pictures of the page that are seen before the page is. The switch in
// the README, moving; the receipt; and the card of a shared link, one in each language.
//
//   node ferramental/vitrine.mjs             takes the ones that are behind the data
//   node ferramental/vitrine.mjs --de-novo   takes them all, for when the page looks different
//   node ferramental/vitrine.mjs --conferir  says which are behind, and exits 1 if any is
//
// The first two are of the page that was built, `out/`, in the Chrome that is on the machine:
// nothing is drawn again by hand to look like it. The card is a layout of its own, in
// `cartao.mjs`, put inside that page for its fonts and its colors. `--conferir` needs
// neither the page nor the browser.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { enderecoDoRecibo } from '../lib/recibo.ts'
import { abrirChrome, acharChrome, servir } from '../testes/chrome.mjs'
import { RAIZ, RETORNO, atrasados, figuras } from './figuras.mjs'
import { escreverGif, indexar, paletaDe } from './gif.mjs'
import { escreverPng, lerPng } from './png.mjs'

/** 25 frames a second, which is what a GIF can say exactly: 4 hundredths. */
const QUADRO = 40

const TELAS = {
  // The eight columns, with nothing cut: the table takes 960px, and the margins of the page.
  larga: { largura: 1012, altura: 790, densidade: 1.5 },
  // What a phone shows, for whoever reads the README on one.
  estreita: { largura: 390, altura: 860, densidade: 2 },
  // Wide enough for the receipt to hang beside the table, and tall enough for all of it.
  recibo: { largura: 1440, altura: 1000, densidade: 2 },
  // Twice the size it goes out in. See `metade`.
  cartao: { largura: 1200, altura: 630, densidade: 2 },
}

// ── what runs inside the page ─────────────────────────────────────────────

/**
 * THE CLOCK OF THE PAGE, IN OUR HAND. Each frame is the page at that exact moment, however
 * long the machine took to get there: recorded as it plays, a busy one stutters, and the
 * stutter stays in the README for months.
 *
 * `passar(ms)` runs the timers that are due and puts every movement, of the stylesheet or of
 * the script, where it would be.
 */
const relogio = () => {
  let agora = 0
  const timers = []
  const comecou = new Map()
  window.setTimeout = (f, ms = 0) => timers.push({ f, em: agora + ms })
  window.clearTimeout = (id) => {
    if (timers[id - 1]) timers[id - 1].f = null
  }
  const pintar = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
  window.passar = async (ms) => {
    agora += ms
    for (const timer of timers) {
      if (!timer.f || timer.em > agora) continue
      const { f } = timer
      timer.f = null
      f()
    }
    await pintar()
    for (const animacao of document.getAnimations()) {
      if (!comecou.has(animacao)) comecou.set(animacao, agora)
      const passado = agora - comecou.get(animacao)
      if (passado >= animacao.effect.getComputedTiming().endTime) animacao.finish()
      else {
        animacao.pause()
        animacao.currentTime = passado
      }
    }
    await pintar()
  }
}

/** The arrow of the mouse, or the mark of a finger: a browser with no window has neither. */
const ponteiro = (dedo) => {
  const e = document.body.appendChild(document.createElement('div'))
  e.style.cssText = 'position:fixed;left:0;top:0;z-index:99;pointer-events:none;opacity:0'
  e.innerHTML = dedo
    ? '<div style="width:44px;height:44px;margin:-22px;border-radius:50%;background:var(--tinta);opacity:.45"></div>'
    : '<svg width="22" height="26" viewBox="0 0 22 26" style="display:block;margin:-2px"><path d="M2 2v18.5l4.6-4 3 7 3.6-1.6-3-6.8h6.3z" fill="var(--tinta)" stroke="var(--fundo)" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  window.apontar = (x, y, opacidade = 1, escala = 1) => {
    e.style.opacity = opacidade
    e.style.transform = `translate(${x}px, ${y}px) scale(${escala})`
  }
}

const naTabela = (coluna, quantas) =>
  [...document.querySelectorAll('.tabela tbody tr')].slice(0, quantas).map((linha) => {
    const numero = linha.querySelector(`a[href$="/${coluna}"]`)
    return [numero.hash, numero.innerText.replace(/[*†]/g, '').trim()]
  })

// ── the recording ─────────────────────────────────────────────────────────

/**
 * THE SWITCH, THERE AND BACK, starting and ending in the reading the page opens in: the first
 * frame is all there is in a place that does not play it, and it has to be one this site stands
 * by. Every frame of the naive one has the notice in it, on the frame and on each row.
 *
 * THE STILL IS THE LAST FRAME, for whoever turned movement off. It was the moment of the
 * strokes, and stopped there it contradicts itself: Assayed on the switch, "not checked" on
 * every row, and the company that would be in the top 10 still in first place.
 */
async function gravarTroca(aba, { tela, diz }) {
  const dedo = tela === 'estreita'
  await aba.rodar(relogio)
  await aba.rodar(ponteiro, dedo)
  const passar = (ms) => aba.rodar((t) => window.passar(t), ms)
  const apontar = (...onde) => aba.rodar((...o) => window.apontar(...o), ...onde)

  const { recorte, lugares } = await aba.rodar(() => {
    const [chave, quadro] = ['.chave', '.quadro'].map((s) =>
      document.querySelector(s).getBoundingClientRect(),
    )
    const y = Math.floor(chave.top - 16)
    const fim = Math.ceil(Math.min(innerHeight, quadro.bottom + 16))
    const lugar = (qual) => {
      const { left, top, width, height } = document
        .querySelector(`.chave [data-qual=${qual}]`)
        .getBoundingClientRect()
      return { meio: [left + width / 2, top + height / 2], canto: [left + width - 14, top + 25] }
    }
    return {
      recorte: { x: 0, y, width: innerWidth, height: fim - y, scale: 1 },
      lugares: { ingenua: lugar('ingenua'), conferida: lugar('conferida') },
    }
  })
  const quadros = []
  const foto = async (ms) => quadros.push({ ...(await fotografar(aba, recorte)), ms })
  /** The movement that starts now, frame by frame, with a longer look at one of them. */
  const andar = async (total, demorar = {}) => {
    for (let t = QUADRO; t <= total; t += QUADRO) {
      await passar(QUADRO)
      await foto(demorar[t] ?? QUADRO)
    }
  }
  const conferir = async (qual) => {
    const naTela = await aba.rodar(naTabela, RETORNO, diz[qual].length)
    const nosDados = diz[qual].map(({ companhia, retorno }) => [
      enderecoDoRecibo(companhia, RETORNO),
      retorno,
    ])
    if (JSON.stringify(naTela) !== JSON.stringify(nosDados)) {
      throw new Error(`a página de out/ não mostra os dados de hoje: npm run build\n${naTela}`)
    }
  }
  /** Goes to the other name on the switch and presses it. */
  const trocar = async (para) => {
    const [ate, de] = [para, para === 'ingenua' ? 'conferida' : 'ingenua'].map((q) => lugares[q])
    if (dedo) {
      for (const [opacidade, escala] of [
        [0.5, 1.5],
        [1, 1.2],
        [1, 1],
      ]) {
        await apontar(...ate.meio, opacidade, escala)
        await foto(QUADRO)
      }
    } else {
      const PASSOS = 9
      for (let n = 1; n <= PASSOS; n++) {
        const t = n / PASSOS
        const suave = t * t * (3 - 2 * t)
        await apontar(...ate.canto.map((c, eixo) => de.canto[eixo] + (c - de.canto[eixo]) * suave))
        await foto(n === PASSOS ? 160 : QUADRO)
      }
    }
    await aba.tocar(`.chave [data-qual=${para}]`)
    if (dedo) await apontar(0, 0, 0)
  }

  // The page opens by revenue. The recording starts where the switch leaves it.
  for (const qual of ['ingenua', 'conferida']) {
    await aba.tocar(`.chave [data-qual=${qual}]`)
    for (let t = 0; t < 1600; t += 200) await passar(200)
  }
  if (!dedo) await apontar(...lugares.conferida.canto)
  await conferir('conferida')
  await foto(1800)

  await trocar('ingenua')
  await andar(640)
  await conferir('ingenua')
  await foto(2400)

  await trocar('conferida')
  // On the page the strokes stay for a blink before the rows go. Here they are read.
  await andar(640, { 640: 1500 })
  await andar(720)
  await conferir('conferida')
  await foto(3000)

  const { largura, altura } = quadros[0]
  const paleta = paletaDe(quadros.map((q) => q.cores))
  const indices = indexar(paleta)
  const prontos = quadros.map(({ cores, ms }) => ({ indices: indices(cores), ms }))
  return (texto) => [
    escreverGif({ largura, altura, paleta, quadros: prontos, texto }),
    escreverPng(largura, altura, prontos.at(-1).indices, { paleta, texto }),
  ]
}

// ── the still ones ────────────────────────────────────────────────────────

async function fotografar(aba, clip) {
  const { data } = await aba.pedir('Page.captureScreenshot', {
    format: 'png',
    optimizeForSpeed: true,
    ...(clip && { clip }),
  })
  return lerPng(Buffer.from(data, 'base64'))
}

/** In 255 colors: for a page of text, the same picture in fewer bytes. */
function parada({ largura, altura, cores }) {
  const paleta = paletaDe([cores])
  const indices = indexar(paleta)(cores)
  return (texto) => [escreverPng(largura, altura, indices, { paleta, texto })]
}

/**
 * Each pixel out of four. A letter 250px tall has steps in its curves when Chrome draws it at
 * the size it goes out in, and none when it is drawn at twice that.
 */
function metade({ largura, altura, cores }) {
  const [w, h] = [largura / 2, altura / 2]
  const menores = new Uint32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const quatro = [0, 1, largura, largura + 1].map((d) => cores[2 * y * largura + 2 * x + d])
      const canal = (bits) => quatro.reduce((s, cor) => s + ((cor >> bits) & 255), 2) >> 2
      menores[y * w + x] = (canal(16) << 16) | (canal(8) << 8) | canal(0)
    }
  }
  return { largura: w, altura: h, cores: menores }
}

/** The receipt, whole, from the slot it hangs from to where it was torn. */
async function retratarRecibo(aba, { diz }) {
  const { nome, total, clip } = await aba.esperar(() => {
    const papel = document.querySelector('aside .papel')
    if (!papel?.querySelector('ol li') || papel.closest('.impressora')?.getAnimations().length)
      return null
    const { left, top, width, height } = papel.getBoundingClientRect()
    const margem = 24
    return {
      nome: papel.querySelector('header p').textContent,
      total: papel.querySelector('.papel-total').textContent,
      clip: {
        x: left - margem,
        y: top,
        width: width + 2 * margem,
        height: height + margem,
        scale: 1,
      },
    }
  })
  if (nome !== diz.companhia.nome || !total.includes(diz.retorno)) {
    throw new Error(`o recibo de out/ não é o dos dados de hoje: npm run build\n${nome}, ${total}`)
  }
  return parada(await fotografar(aba, clip))
}

async function retratarCartao(aba, { diz }) {
  await aba.rodar(async (html) => {
    // React is still putting the page together, and would put it back over the card.
    window.stop()
    document.documentElement.replaceChild(document.createElement('body'), document.body)
    document.body.innerHTML = html
    const numero = document.querySelector('.numero')
    if (numero) {
      numero.style.fontSize = '100px'
      const { width } = numero.firstElementChild.getBoundingClientRect()
      numero.style.fontSize = `${Math.min(300, (1072 / width) * 100)}px`
    }
    await document.fonts.ready
  }, diz)
  return parada(metade(await fotografar(aba)))
}

// ── the gate, and the work ────────────────────────────────────────────────

async function principal() {
  const todas = figuras()
  const pedidas = process.argv.includes('--de-novo')
    ? todas
    : todas.filter((f) => atrasados(f).length > 0)
  if (!pedidas.length) {
    console.log('vitrine: as imagens dizem os números de hoje')
    return 0
  }
  if (process.argv.includes('--conferir')) {
    for (const { arquivos } of pedidas) console.error(`vitrine: ${arquivos.join(', ')} em atraso`)
    console.error('  Refaça com: npm run build && node ferramental/vitrine.mjs')
    return 1
  }

  const chromeDaqui = acharChrome()
  if (!chromeDaqui) throw new Error('não achei o Chrome; CHROME diz onde ele está')
  if (!existsSync(join(RAIZ, 'out', 'index.html'))) throw new Error('sem out/: npm run build')
  const { urlBase } = JSON.parse(readFileSync(join(RAIZ, 'conteudo', 'site.json'), 'utf8')).meta
  const site = await servir(join(RAIZ, 'out'), new URL(urlBase).pathname)
  const chrome = await abrirChrome(chromeDaqui, join(RAIZ, '.next', 'cache', 'chrome'))
  try {
    for (const figura of pedidas) {
      const { tipo, tela, diz, arquivos, lacre } = figura
      const recibo = tipo === 'recibo' ? enderecoDoRecibo(diz.companhia, RETORNO) : ''
      const aba = await chrome.aba(TELAS[tela])
      await aba.ir(`${site.endereco}/en/${recibo}`)
      await aba.esperar(() => document.querySelector('.chave')?.matches(':enabled'))
      const tirar = { troca: gravarTroca, recibo: retratarRecibo, cartao: retratarCartao }[tipo]
      const prontos = (await tirar(aba, figura))(lacre)
      await aba.fechar()
      arquivos.forEach((arquivo, i) => {
        mkdirSync(dirname(join(RAIZ, arquivo)), { recursive: true })
        writeFileSync(join(RAIZ, arquivo), prontos[i])
        console.log(`${arquivo} · ${(prontos[i].length / 1024).toFixed(0)} KB`)
      })
    }
  } finally {
    await chrome.fechar()
    site.fechar()
  }
  return 0
}

process.exitCode = await principal()
