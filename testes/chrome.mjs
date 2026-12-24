// A REAL BROWSER, with nothing installed for it: the Chrome that is on the machine, driven
// over its own debugging protocol with the `WebSocket` that comes with Node. A library here
// would bring a second browser of 150 MB to click on a link. `navegador.mjs` uses the page with
// it, and `ferramental/vitrine.mjs` takes its picture.
//
// Headless always: a window that opens by itself in the middle of somebody's work is a
// test nobody runs twice.

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'

const LUGARES = {
  win32: ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA']
    .filter((v) => process.env[v])
    .map((v) => join(process.env[v], 'Google', 'Chrome', 'Application', 'chrome.exe')),
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
}

/** Where Chrome is, or `null`. `CHROME` says another place. */
export const acharChrome = () =>
  [process.env.CHROME, ...(LUGARES[process.platform] ?? [])].find((c) => c && existsSync(c)) ?? null

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}

/** `out/` the way GitHub Pages serves it: inside the folder of the site, with its 404. */
export async function servir(raiz, pasta) {
  const servidor = createServer((pedido, resposta) => {
    const { pathname } = new URL(pedido.url, 'http://x')
    let arquivo = join(raiz, pathname.slice(pasta.length))
    if (existsSync(arquivo) && statSync(arquivo).isDirectory())
      arquivo = join(arquivo, 'index.html')
    const achou = pathname.startsWith(`${pasta}/`) && existsSync(arquivo)
    if (!achou) arquivo = join(raiz, '404.html')
    resposta.writeHead(achou ? 200 : 404, {
      'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream',
    })
    resposta.end(readFileSync(arquivo))
  })
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok))
  return {
    endereco: `http://127.0.0.1:${servidor.address().port}${pasta}`,
    fechar: () => servidor.close(),
  }
}

/**
 * `{ aba, fechar }`: each `aba()` is a tab with nothing of the one before.
 *
 * `perfil` is a folder that stays. Chrome writes dozens of megabytes to start, and a new
 * folder per run would be a disk filling up in silence; the tabs do not write in it.
 */
export async function abrirChrome(caminho, perfil) {
  mkdirSync(perfil, { recursive: true })
  const processo = spawn(
    caminho,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${perfil}`,
      '--no-first-run',
      '--mute-audio',
      '--hide-scrollbars',
      // The runner has no user namespaces, and the only page opened is our own.
      ...(process.env.CI ? ['--no-sandbox'] : []),
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
  )
  const endereco = await new Promise((ok, falha) => {
    let saida = ''
    processo.stderr.on('data', (pedaco) => {
      saida += pedaco
      const achado = /ws:\/\/\S+/.exec(saida)
      if (achado) ok(achado[0])
    })
    processo.on('exit', (codigo) => falha(new Error(`o Chrome saiu com ${codigo}:\n${saida}`)))
  })
  const canal = new WebSocket(endereco)
  await new Promise((ok) => (canal.onopen = ok))

  let ultimo = 0
  const esperando = new Map()
  const ouvintes = new Map()
  canal.onmessage = ({ data }) => {
    const { id, sessionId, method, params, result, error } = JSON.parse(data)
    if (!id) return ouvintes.get(sessionId)?.(method, params)
    const { ok, falha } = esperando.get(id)
    esperando.delete(id)
    if (error) falha(new Error(error.message))
    else ok(result)
  }
  const mandar = (method, params = {}, sessionId = undefined) =>
    new Promise((ok, falha) => {
      esperando.set(++ultimo, { ok, falha })
      canal.send(JSON.stringify({ id: ultimo, method, params, sessionId }))
    })

  async function aba({ largura, altura, densidade = 1, script = true, movimento = true }) {
    // A context of its own: no cache, no history and no storage from the test before.
    const { browserContextId } = await mandar('Target.createBrowserContext')
    const { targetId } = await mandar('Target.createTarget', {
      url: 'about:blank',
      browserContextId,
    })
    const { sessionId } = await mandar('Target.attachToTarget', { targetId, flatten: true })
    const pedir = (method, params) => mandar(method, params, sessionId)
    const erros = []
    ouvintes.set(sessionId, (method, params) => {
      if (method === 'Runtime.exceptionThrown') {
        const { exception, text } = params.exceptionDetails
        erros.push(exception?.description ?? text)
      }
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        erros.push(params.args.map((a) => a.value ?? a.description).join(' '))
      }
      if (method === 'Network.responseReceived' && params.response.status >= 400) {
        erros.push(`${params.response.status} ${params.response.url}`)
      }
    })
    await pedir('Runtime.enable')
    await pedir('Network.enable')
    await pedir('Page.enable')
    const celular = largura < 640
    await pedir('Emulation.setDeviceMetricsOverride', {
      width: largura,
      height: altura,
      deviceScaleFactor: densidade,
      mobile: celular,
    })
    if (celular) await pedir('Emulation.setTouchEmulationEnabled', { enabled: true })
    if (!script) await pedir('Emulation.setScriptExecutionDisabled', { value: true })
    // Said either way: a server with no screen asks for less movement by itself.
    await pedir('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: movimento ? 'no-preference' : 'reduce' }],
    })

    /** Runs in the page. A function with its arguments, or an expression. */
    const rodar = async (oque, ...argumentos) => {
      const expression =
        typeof oque === 'function' ? `(${oque})(...${JSON.stringify(argumentos)})` : oque
      const { result, exceptionDetails } = await pedir('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      })
      if (exceptionDetails) {
        throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
      }
      return result.value
    }
    /** Until it is true, and not for a number of milliseconds that fits this machine today. */
    const esperar = async (oque, ...argumentos) => {
      const prazo = Date.now() + 15_000
      while (Date.now() < prazo) {
        const valor = await rodar(oque, ...argumentos)
        if (valor) return valor
        await new Promise((ok) => setTimeout(ok, 40))
      }
      throw new Error(`esperou 15 s por ${oque} ${JSON.stringify(argumentos)}`)
    }
    const TECLAS = {
      Tab: 9,
      Enter: 13,
      Escape: 27,
      ' ': 32,
      PageUp: 33,
      PageDown: 34,
      End: 35,
      Home: 36,
      ArrowLeft: 37,
      ArrowUp: 38,
      ArrowRight: 39,
      ArrowDown: 40,
    }
    /** A key of the keyboard, and not a synthetic event: Tab only walks with this one. */
    const tecla = async (key, modifiers = 0) => {
      const comum = {
        key,
        code: key === ' ' ? 'Space' : key,
        windowsVirtualKeyCode: TECLAS[key],
        modifiers,
      }
      const text = { Enter: '\r', ' ': ' ' }[key]
      await pedir('Input.dispatchKeyEvent', {
        type: text ? 'keyDown' : 'rawKeyDown',
        ...comum,
        ...(text && { text }),
      })
      await pedir('Input.dispatchKeyEvent', { type: 'keyUp', ...comum })
    }
    /** A finger or a mouse on the middle of an element, wherever it really is. */
    const tocar = async (seletor) => {
      const ponto = await rodar((s) => {
        const alvo = document.querySelector(s)
        alvo.scrollIntoView({ block: 'nearest' })
        const { x, y, width, height } = alvo.getBoundingClientRect()
        return { x: x + width / 2, y: y + height / 2 }
      }, seletor)
      if (celular) {
        await pedir('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ponto] })
        await pedir('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        return
      }
      const mouse = { ...ponto, button: 'left', clickCount: 1 }
      await pedir('Input.dispatchMouseEvent', { type: 'mousePressed', ...mouse })
      await pedir('Input.dispatchMouseEvent', { type: 'mouseReleased', ...mouse })
    }
    const ir = async (url) => {
      await pedir('Page.navigate', { url })
      await esperar(() => document.readyState === 'complete')
    }
    const fechar = () => mandar('Target.disposeBrowserContext', { browserContextId })
    return { erros, esperar, fechar, ir, pedir, rodar, tecla, tocar }
  }

  async function fechar() {
    const saiu = new Promise((ok) => processo.once('exit', ok))
    mandar('Browser.close').catch(() => {})
    await saiu
  }
  return { aba, fechar }
}
