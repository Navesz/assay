/**
 * THE PAGE IN A BROWSER, after `next build`: what no reading of a file can see. Whether
 * Tab gets there, whether Enter opens, where the focus is left, how many companies fit
 * on the first screen of a phone.
 *
 * It runs on `out/`, the files that go up to GitHub Pages, served inside the same folder.
 * Not a `.test.mjs`, because `npm test` comes before the build and there would be nothing
 * to open.
 *
 *   node --test testes/navegador.mjs
 */
import { strict as assert } from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { abrirChrome, acharChrome, servir } from './chrome.mjs'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const lerJson = (...caminho) => JSON.parse(readFileSync(join(RAIZ, 'conteudo', ...caminho), 'utf8'))
const PASTA = new URL(lerJson('site.json').meta.urlBase).pathname
const { empresas } = lerJson('empresas.json')
const { foraDoConjunto } = lerJson('fora.json')
const { recibos } = lerJson('recibos.json')
const { celulaDe, lugares, manchete, ordenar, quantosRiscados, riscadosDoTopo } = await import(
  pathToFileURL(join(RAIZ, 'lib', 'tabela.ts')).href
)
const { contaIngenua, enderecoDoRecibo } = await import(
  pathToFileURL(join(RAIZ, 'lib', 'recibo.ts')).href
)
const { formatosDe } = await import(pathToFileURL(join(RAIZ, 'lib', 'formatos.ts')).href)
const TEXTOS = { '/': lerJson('indicadores.json'), '/en/': lerJson('en', 'indicadores.json') }
const PAGINAS = Object.keys(TEXTOS)

/**
 * THE COMPANIES AND THE NUMBERS COME FROM WHAT IS PUBLISHED, and none is written here. With
 * Petrobras, Vale and their digits typed in, the week they file again the page would be
 * right and this suite would be the one stopping it.
 */
const FORMATOS = {
  '/': formatosDe('pt-BR', TEXTOS['/'].grandezas),
  '/en/': formatosDe('en', TEXTOS['/en/'].grandezas),
}
const POR_RECEITA = ordenar(empresas, 'receita', true)
const TODAS_AS_COLUNAS = ['receita', ...TEXTOS['/'].lista.map((i) => i.chave)]
/** The biggest one where a condition holds: near the top of the table, so quick to get to. */
const aMaior = (vale) => {
  const achada = POR_RECEITA.find(vale)
  assert.ok(achada, `nobody in the data is an example of ${vale}`)
  return achada
}
const temNumero = (coluna) => (c) => {
  const { valor, ingenuo } = celulaDe(c, coluna)
  return valor !== null && ingenuo === undefined
}
/** With every number there and none of them corrected, and a code to be linked by. */
const COMPLETAS = POR_RECEITA.filter(
  (c) => c.tickers.length && TODAS_AS_COLUNAS.every((coluna) => temNumero(coluna)(c)),
)
const [COMPLETA, OUTRA_COMPLETA] = COMPLETAS
const RECUSADA = aMaior(
  (c) => c.tickers.length && celulaDe(c, 'retornoSobrePatrimonio').motivo === 'patrimonio-negativo',
)
/** A cell the way a page writes it. */
const escrito = (pagina, c, coluna) => {
  const { unidade } = TEXTOS[pagina].lista.find((i) => i.chave === coluna) ?? {}
  const { valor } = celulaDe(c, coluna)
  return unidade ? FORMATOS[pagina].indicador(valor, unidade) : FORMATOS[pagina].reais(valor)
}

const CELULAR = { largura: 390, altura: 844 }
const NOTEBOOK = { largura: 1440, altura: 900 }
const MONITOR = { largura: 1920, altura: 1080 }

const CHROME = acharChrome()
// On somebody's machine a browser that is not there is not a defect of the site. In CI it
// is the test having stopped running, and that is what cannot go unnoticed.
const pular =
  CHROME || process.env.CI ? false : 'no Chrome on this machine; CHROME says where it is'

let chrome, site
before(async () => {
  if (pular) return
  assert.ok(CHROME, 'no Chrome on the runner')
  assert.ok(existsSync(join(RAIZ, 'out', 'index.html')), 'there is no out/: npm run build')
  site = await servir(join(RAIZ, 'out'), PASTA)
  chrome = await abrirChrome(CHROME, join(RAIZ, '.next', 'cache', 'chrome'))
})
after(async () => {
  await chrome?.fechar()
  site?.fechar()
})

/** One test in a tab of its own, that also fails if the page complained of anything. */
const naAba = (nome, tela, passos) =>
  test(nome, { skip: pular }, async () => {
    const aba = await chrome.aba(tela)
    // Hydrated, and not only painted: before that the keys go nowhere. The switch is the
    // last to know, a moment after React gets to the table: it is off until then.
    aba.abrir = async (caminho) => {
      await aba.ir(`${site.endereco}${caminho}`)
      if (tela.script === false) return
      await aba.esperar(
        () =>
          Object.keys(document.querySelector('.tabela') ?? {}).some((k) =>
            k.startsWith('__react'),
          ) && document.querySelector('.chave').matches(':enabled'),
      )
    }
    try {
      await passos(aba)
      assert.deepEqual(aba.erros, [], 'errors in the console')
    } finally {
      await aba.fechar()
    }
  })

// ── what runs inside the page ─────────────────────────────────────────────

const focoEm = () =>
  document.activeElement?.getAttribute('href') ?? document.activeElement?.className
const reciboNaTela = () => {
  // Which one is open is said on its number too. While the two disagree, what is on the
  // screen is still the one before.
  const aberto = document.querySelector('a[aria-current]')?.hash ?? ''
  if (location.hash !== aberto) return null
  const papel = [...document.querySelectorAll('.papel')].find((p) => p.checkVisibility())
  // The lines have arrived...
  if (!papel?.querySelector('ol li')) return null
  const [topo, bandeja] = [papel, papel.closest('dialog, aside')].map((e) =>
    e.getBoundingClientRect(),
  )
  // ...and it is printed to the end: the paper is no longer above the slot it comes out of.
  if (papel.closest('.impressora')?.getAnimations().length || topo.top < bandeja.top - 1)
    return null
  return {
    empresa: papel.querySelector('header p').textContent,
    titulo: papel.querySelector('h2').textContent,
    valor: papel.querySelector('.papel-valor')?.textContent ?? null,
    parcelas: papel.querySelectorAll('ol li').length,
    documentos: [...papel.querySelectorAll('a.papel-botao')].map((a) => a.href),
    naCaixa: papel.closest('dialog')?.open ?? false,
  }
}
/** Every text of the page, with what is under `lang="pt-BR"` left out. */
const textosForaDoPortugues = () => {
  const textos = []
  const andar = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT)
  while (andar.nextNode()) {
    const { parentElement: dono, data } = andar.currentNode
    if (data.trim() && !dono.closest('[lang="pt-BR"], script, style')) textos.push(data.trim())
  }
  for (const e of document.querySelectorAll(
    '[aria-label], [placeholder], [title], meta[content]',
  )) {
    for (const nome of ['aria-label', 'placeholder', 'title', 'content']) {
      if (e.hasAttribute(nome)) textos.push(e.getAttribute(nome))
    }
  }
  return textos
}

const abrirRecibo = async (aba, chave) => {
  await aba.rodar((c) => {
    location.hash = c
  }, chave)
  return aba.esperar(reciboNaTela)
}

// ── the receipt ───────────────────────────────────────────────────────────

for (const pagina of PAGINAS) {
  naAba(
    `${pagina} every column opens a receipt with the number of the cell`,
    NOTEBOOK,
    async (aba) => {
      await aba.abrir(pagina)
      const colunas = ['receita', ...TEXTOS[pagina].lista.map((i) => i.chave)]
      const { documento } = recibos[COMPLETA.cnpj].entregas.at(-1)
      for (const coluna of colunas) {
        const chave = enderecoDoRecibo(COMPLETA, coluna)
        await aba.tocar(`a[href="${chave}"]`)
        await aba.esperar((c) => location.hash === c, chave)
        const recibo = await aba.esperar(reciboNaTela)
        const naCelula = await aba.rodar(
          (c) => document.querySelector(`a[href="${c}"]`).textContent,
          chave,
        )
        assert.ok(recibo.valor.endsWith(naCelula), `${coluna}: ${recibo.valor} and ${naCelula}`)
        assert.equal(recibo.parcelas, { receita: 1, alavancagem: 3 }[coluna] ?? 2, coluna)
        // A growth rate has two ends, and each came in a filing of its own.
        assert.equal(recibo.documentos.length, coluna === 'crescimentoDeReceita' ? 2 : 1, coluna)
        assert.match(
          recibo.documentos[0],
          new RegExp(`^https:.*NumeroSequencialDocumento=${documento}$`),
        )
        assert.equal(recibo.naCaixa, false)
      }
      // Seven numbers looked at are not seven steps back.
      assert.equal(await aba.rodar(() => history.length), 2)
    },
  )
}

naAba('a number that was refused opens a receipt that says why', NOTEBOOK, async (aba) => {
  await aba.abrir('/')
  await abrirRecibo(aba, enderecoDoRecibo(RECUSADA, RETORNO))
  const total = await aba.rodar(() => document.querySelector('.papel-total').innerText)
  assert.match(total, /PL negativo/)
  const daria = FORMATOS['/'].indicador(contaIngenua(RETORNO, recibos[RECUSADA.cnpj]), 'porcento')
  assert.equal(await aba.rodar(() => document.querySelector('.papel-total s').textContent), daria)
})

naAba('the address with a receipt opens it again, with the row in sight', NOTEBOOK, async (aba) => {
  // Out of the first screen of the panel, so that it has to be brought.
  const longe = COMPLETAS.at(30)
  await aba.abrir(`/${enderecoDoRecibo(longe, 'alavancagem')}`)
  const antes = await aba.esperar(reciboNaTela)
  const aVista = () => {
    const [linha, painel] = ['a[aria-current]', '.painel-tabela'].map((s) =>
      document.querySelector(s).getBoundingClientRect(),
    )
    return linha.top > painel.top && linha.bottom < painel.bottom && scrollY === 0
  }
  assert.ok(await aba.esperar(aVista))
  await aba.pedir('Page.reload')
  await aba.esperar(() => document.readyState === 'complete')
  const depois = await aba.esperar(reciboNaTela)
  assert.deepEqual(depois, antes)
  assert.equal(depois.empresa, longe.nome)
})

naAba('an address of nothing opens nothing', CELULAR, async (aba) => {
  await aba.abrir('/#data')
  assert.equal(await aba.rodar(reciboNaTela), null)
  assert.equal(await aba.rodar(() => document.querySelector('dialog')), null)
})

const BANCO = foraDoConjunto.find((e) => e.motivo === 'plano-de-banco' && e.codigos.length)

for (const tela of [CELULAR, NOTEBOOK]) {
  naAba(
    `at ${tela.largura} the receipt of a company that is not in the table says why`,
    tela,
    async (aba) => {
      // Printed to the end: a tap on paper that is still coming out lands somewhere else.
      const papel = () => {
        const p = [...document.querySelectorAll('.papel')].find((e) => e.checkVisibility())
        return p?.closest('.impressora')?.getAnimations().length === 0 && p.innerText
      }
      const { foraDoConjunto: textos, recibo } = TEXTOS['/en/']
      const { titulo } = textos.motivos.find((m) => m.chave === BANCO.motivo)
      await aba.abrir(`/en/#${BANCO.codigos[0]}/margemLiquida`)
      const dito = await aba.esperar(papel)
      for (const parte of [BANCO.codigos[0], textos.naoEsta, BANCO.nome, titulo]) {
        assert.ok(dito.includes(parte), `${parte} is not in: ${dito}`)
      }
      // The way out is the list, open and in sight, and nothing over it.
      await aba.tocar('.papel .de-fora-link')
      await aba.esperar((motivo) => {
        const lista = document.getElementById(`fora-${motivo}`)
        const { top } = lista.getBoundingClientRect()
        return (
          lista.checkVisibility() &&
          top > 0 &&
          top < innerHeight &&
          !document.querySelector('dialog')
        )
      }, BANCO.motivo)

      // A code nobody has is said too. Before, the example stayed there under that address.
      await aba.rodar(() => {
        location.hash = '#XXXX9/receita'
      })
      const deNinguem = await aba.esperar(
        `(() => { const p = (${papel})(); return p && p.includes('XXXX9') && p })()`,
      )
      assert.ok(deNinguem.includes(recibo.semRecibo) && deNinguem.includes(recibo.desconhecido))
    },
  )
}

naAba('the lines that do not arrive are said, and asked for again', NOTEBOOK, async (aba) => {
  await aba.abrir('/')
  await aba.pedir('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  })
  await aba.rodar(
    (c) => {
      location.hash = c
    },
    enderecoDoRecibo(OUTRA_COMPLETA, 'margemLiquida'),
  )
  const { falhou, denovo } = TEXTOS['/'].recibo
  await aba.esperar((t) => document.querySelector('.papel').innerText.includes(t), falhou)
  // What is known without the lines is already there.
  assert.ok(
    (await aba.rodar(() => document.querySelector('.papel-valor').textContent)).startsWith(
      escrito('/', OUTRA_COMPLETA, 'margemLiquida'),
    ),
  )
  await aba.pedir('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  })
  await aba.rodar((t) => {
    ;[...document.querySelectorAll('.papel button')].find((b) => b.textContent === t).click()
  }, denovo)
  await aba.esperar(() => document.querySelectorAll('.papel ol li').length === 2)
  aba.erros.length = 0 // the browser says it was offline, and it was
})

naAba(
  'the link of a receipt can be copied, also of the one nobody opened',
  NOTEBOOK,
  async (aba) => {
    await aba.abrir('/en/')
    const { copiar, copiado } = TEXTOS['/en/'].recibo
    // Into a variable, and not into the clipboard of whoever is running this.
    await aba.rodar(() => {
      navigator.clipboard.writeText = async (texto) => {
        window.copiado = texto
      }
    })
    const apertar = (t) => {
      ;[...document.querySelectorAll('.papel button')].find((b) => b.textContent === t).click()
    }
    await aba.rodar(apertar, copiar)
    await aba.esperar((t) => document.querySelector('.papel').innerText.includes(t), copiado)
    const link = await aba.rodar(() => window.copiado)
    // The one on display: the winner of the headline, that has its proof beside it.
    const exemplo = enderecoDoRecibo(
      manchete(empresas)?.campea ??
        empresas.find((c) => celulaDe(c, RETORNO).ingenuo !== undefined),
      RETORNO,
    )
    assert.equal(link, `${site.endereco}/en/${exemplo}`)
    // Where the browser does not let it, the address goes to where it can be copied from.
    await aba.rodar(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error('NotAllowedError'))
    })
    await aba.rodar(apertar, copiar)
    await aba.esperar((c) => location.hash === c, exemplo)
  },
)

// ── the two readings ──────────────────────────────────────────────────────

const RETORNO = 'retornoSobrePatrimonio'
const CAMPEA = ordenar(empresas, RETORNO, true, 'ingenua')[0]
const PRIMEIRA = ordenar(empresas, RETORNO, true)[0]

/** The state of the table, said by what is on the screen and not by its attributes. */
const naTabela = (coluna) => {
  const visivel = (e) => e?.checkVisibility() ?? false
  const [linha] = document.querySelectorAll('.tabela tbody tr')
  const [riscado] = linha.querySelectorAll(`a[href$="/${coluna}"] .riscado`)
  return {
    primeira: linha.querySelector('a').hash,
    marcada: document.querySelector('.chave :checked').parentElement.dataset.qual,
    // The words on the row that no crop of the naive table goes without.
    avisadas: [...document.querySelectorAll('.linha-ingenua')].filter(visivel).length,
    linhas: [...document.querySelectorAll('.tabela tbody tr')].filter(visivel).length,
    motivos: [...document.querySelectorAll('.riscado + .so-conferida')].filter(visivel).length,
    riscado: riscado ? new DOMMatrix(getComputedStyle(riscado, '::after').transform).a === 1 : null,
    faixa: document.querySelector('.faixa').innerText.replace(/\s+/g, ' ').trim(),
    andando: document.querySelector('.tabela').getAnimations({ subtree: true }).length > 0,
  }
}
const emLeitura = (aba, qual, primeira) =>
  aba.esperar(
    `(() => { const t = (${naTabela})('${RETORNO}');
      return t.marcada === '${qual}' && t.primeira.startsWith('${primeira}') && !t.andando && t })()`,
  )
const linhaDe = (companhia) => enderecoDoRecibo(companhia, '')

for (const [como, tela, trocar] of [
  ['the mouse', NOTEBOOK, (aba, qual) => aba.tocar(`.chave [data-qual=${qual}]`)],
  ['a finger', CELULAR, (aba, qual) => aba.tocar(`.chave [data-qual=${qual}]`)],
  [
    'the keyboard',
    NOTEBOOK,
    async (aba, qual) => {
      // From the top of the page, with nothing but Tab and the arrows.
      if (qual === 'ingenua') {
        for (let n = 0; n < 6; n++) {
          await aba.tecla('Tab')
          if (await aba.rodar(() => document.activeElement.name === 'leitura')) break
        }
      }
      assert.ok(await aba.rodar(() => document.activeElement.closest('.chave') !== null))
      await aba.tecla(qual === 'ingenua' ? 'ArrowLeft' : 'ArrowRight')
    },
  ],
]) {
  naAba(`the switch goes to the naive ranking and back with ${como}`, tela, async (aba) => {
    await aba.abrir('/en/')
    const { leitura } = TEXTOS['/en/']
    const n = quantosRiscados(empresas)
    const dizendo = (molde) => molde.replace('{n}', n)

    const aoAbrir = await aba.rodar(naTabela, RETORNO)
    assert.equal(aoAbrir.marcada, 'conferida')
    assert.equal(aoAbrir.avisadas, 0)
    assert.equal(aoAbrir.motivos > 0, true)
    assert.equal(aoAbrir.faixa, `${dizendo(leitura.riscados)} ${leitura.convite}`)

    await trocar(aba, 'ingenua')
    const ingenua = await emLeitura(aba, 'ingenua', linhaDe(CAMPEA))
    assert.equal(ingenua.avisadas, ingenua.linhas, 'a row of the naive table with no notice')
    assert.equal(ingenua.linhas, tela === CELULAR ? 20 : empresas.length)
    assert.equal(ingenua.motivos, 0)
    assert.equal(ingenua.riscado, false)
    assert.equal(ingenua.faixa, dizendo(leitura.avisoIngenua))

    await trocar(aba, 'conferida')
    const conferida = await emLeitura(aba, 'conferida', linhaDe(PRIMEIRA))
    assert.equal(conferida.avisadas, 0)
    assert.equal(conferida.riscado, null, 'the first place is struck out')
    // Who fell is said by name next to the table, in the order they had.
    const caidos = await aba.rodar(() =>
      [...document.querySelectorAll('.caidos a')].map((a) => a.hash),
    )
    assert.deepEqual(
      caidos,
      riscadosDoTopo(empresas, RETORNO, true, 10).map((c) => enderecoDoRecibo(c, RETORNO)),
    )
    assert.ok(caidos.length > 0)
  })
}

naAba(
  'the false numbers are struck out where they are, and only then lose the place',
  NOTEBOOK,
  async (aba) => {
    await aba.abrir('/')
    await aba.tocar('.chave [data-qual=ingenua]')
    await emLeitura(aba, 'ingenua', linhaDe(CAMPEA))
    await aba.tocar('.chave [data-qual=conferida]')
    // The strokes: already the checked reading, still the order of the other.
    const riscando = await aba.esperar(
      `(() => { const t = (${naTabela})('${RETORNO}'); return t.riscado && t })()`,
    )
    assert.equal(riscando.marcada, 'conferida')
    assert.ok(riscando.primeira.startsWith(linhaDe(CAMPEA)))
    await emLeitura(aba, 'conferida', linhaDe(PRIMEIRA))
    // Changing one's mind halfway leaves the table in the last thing asked for.
    for (const qual of ['ingenua', 'conferida', 'ingenua']) {
      await aba.tocar(`.chave [data-qual=${qual}]`)
    }
    await emLeitura(aba, 'ingenua', linhaDe(CAMPEA))
    await new Promise((ok) => setTimeout(ok, 1000))
    const depois = await aba.rodar(naTabela, RETORNO)
    assert.equal(depois.marcada, 'ingenua')
    assert.equal(depois.avisadas, empresas.length)
  },
)

naAba(
  'the receipt next to the naive ranking says why its first place is wrong',
  NOTEBOOK,
  async (aba) => {
    await aba.abrir('/en/')
    await aba.tocar('.chave [data-qual=ingenua]')
    await emLeitura(aba, 'ingenua', linhaDe(CAMPEA))
    await aba.esperar(
      (nome) =>
        document.querySelector('.papel header p').textContent === nome &&
        document.querySelectorAll('.papel ol li').length === 2,
      CAMPEA.nome,
    )
    const { motivos } = TEXTOS['/en/'].semNumero
    const total = await aba.rodar(() => document.querySelector('.papel-total').innerText)
    const { motivo } = celulaDe(CAMPEA, RETORNO)
    assert.ok(total.includes(motivos.find((m) => m.chave === motivo).texto))
    // Opening it did not put anything in the address.
    assert.equal(await aba.rodar(() => location.hash), '')
  },
)

naAba('whoever chose a ratio keeps it, in the direction they chose', NOTEBOOK, async (aba) => {
  await aba.abrir('/')
  const cabeca = '.tabela thead th:nth-child(7) button' // the leverage
  await aba.tocar(cabeca)
  await aba.tocar(cabeca)
  await aba.rodar(() => (document.querySelector('.painel-tabela').scrollTop = 3000))
  await aba.tocar('.chave [data-qual=ingenua]')
  const [menor] = ordenar(empresas, 'alavancagem', false, 'ingenua')
  await emLeitura(aba, 'ingenua', linhaDe(menor))
  const { ordem, rolado } = await aba.rodar(() => ({
    ordem: document.querySelector('.tabela th:nth-child(7)').ariaSort,
    rolado: document.querySelector('.painel-tabela').scrollTop,
  }))
  assert.equal(ordem, 'ascending')
  assert.equal(rolado, 0) // where the ranking that changed is
})

naAba('nobody gets to the naive reading by a link or by coming back', NOTEBOOK, async (aba) => {
  await aba.abrir('/en/')
  const antes = await aba.rodar(() => location.href)
  await aba.tocar('.chave [data-qual=ingenua]')
  await emLeitura(aba, 'ingenua', linhaDe(CAMPEA))
  assert.equal(await aba.rodar(() => location.href), antes)
  assert.equal(await aba.rodar(() => localStorage.length + sessionStorage.length), 0)
  await aba.pedir('Page.reload')
  await aba.esperar(() => document.readyState === 'complete')
  assert.equal((await aba.rodar(naTabela, RETORNO)).marcada, 'conferida')
  // The browser that fills forms back in is told not to do it with this one.
  const lembrados = () =>
    [...document.querySelectorAll('.chave input')].filter((i) => i.autocomplete !== 'off').length
  assert.equal(await aba.rodar(lembrados), 0)
})

naAba('who does not know what the switch is for is invited to it', CELULAR, async (aba) => {
  await aba.abrir('/en/')
  const convite = () => {
    const { top, bottom } = document.querySelector('.convite').getBoundingClientRect()
    return top > 0 && bottom < innerHeight
  }
  assert.ok(await aba.rodar(convite), 'the invitation is not on the first screen')
  await aba.tocar('.convite')
  await emLeitura(aba, 'ingenua', linhaDe(CAMPEA))
  // The button is gone, and the focus is on the switch it moved: one arrow goes back.
  assert.equal(await aba.rodar(() => document.querySelector('.convite')), null)
  await aba.tecla('ArrowRight')
  await emLeitura(aba, 'conferida', linhaDe(PRIMEIRA))
  // From here on the list of who fell says what it said.
  assert.equal(await aba.rodar(() => document.querySelector('.convite')), null)
})

const pesquisar = async (aba, texto) => {
  await aba.rodar(() => {
    const campo = document.querySelector('input[type=search]')
    campo.focus()
    campo.select()
  })
  await aba.pedir('Input.insertText', { text: texto })
}

naAba('a search does not promote anybody to the top 10', NOTEBOOK, async (aba) => {
  await aba.abrir('/en/')
  // Struck out in the revenue, by which the table is sorted when it opens, and far from the
  // first places: alone on the screen, the page said it would be in the top 10.
  const dez = ordenar(empresas, 'receita', true, 'ingenua').slice(0, 10)
  const alguem = empresas.find((c) => c.receitaRiscada && !dez.includes(c))
  const naLinha = () => ({
    linhas: document.querySelectorAll('.tabela tbody tr').length,
    caidos: [...document.querySelectorAll('.caidos a')].map((a) => a.hash),
    lugar: getComputedStyle(document.querySelector('.tabela tbody th'), '::before').content,
  })
  const buscar = async (c, coluna) => {
    await pesquisar(aba, c.tickers[0] ?? c.nome)
    await aba.esperar(
      (nome) => document.querySelector('.tabela .linha-nome')?.textContent === nome,
      c.nome,
    )
    const visto = await aba.rodar(naLinha)
    const lugar = lugares(empresas, coluna, true, 'conferida').get(c.cnpj)
    // Its place in the whole ranking, and not the first one of a list of one.
    if (lugar) assert.match(visto.lugar, new RegExp(`"${lugar}"`), c.nome)
    return visto
  }
  if (alguem) assert.deepEqual((await buscar(alguem, 'receita')).caidos, [])
  await buscar(COMPLETAS.at(25), 'receita')

  // By return on equity: who would be there is still said, and who would not is not.
  await aba.tocar('.tabela thead th:nth-child(5) button')
  const doTopo = riscadosDoTopo(empresas, RETORNO, true, 10)
  const foraDoTopo = empresas.find(
    (c) => celulaDe(c, RETORNO).ingenuo !== undefined && !doTopo.includes(c),
  )
  assert.deepEqual((await buscar(foraDoTopo, RETORNO)).caidos, [])
  const { caidos } = await buscar(doTopo[0], RETORNO)
  assert.ok(caidos.includes(enderecoDoRecibo(doTopo[0], RETORNO)))
})

for (const pagina of PAGINAS) {
  naAba(`${pagina} a search for a bank finds out why it is not there`, CELULAR, async (aba) => {
    await aba.abrir(pagina)
    const { foraDoConjunto: textos, rotulos } = TEXTOS[pagina]
    for (const [busca, empresa] of [
      [BANCO.codigos[0].toLowerCase(), BANCO],
      // The way people write it. In the register of the CVM it is "BCO BRASIL S.A.".
      ['banco do brasil', foraDoConjunto.find((e) => e.nome === 'BCO BRASIL S.A.')],
    ]) {
      if (!empresa) continue
      await pesquisar(aba, busca)
      const nota = await aba.esperar(
        `(() => { const n = document.querySelector('.de-fora')?.innerText;
          return n?.includes(${JSON.stringify(empresa.nome)}) && n })()`,
      )
      const { titulo } = textos.motivos.find((m) => m.chave === empresa.motivo)
      assert.ok(nota.includes(textos.naoEsta) && nota.includes(titulo), nota)
    }
    // Nobody at all, on either side: that and nothing else.
    await pesquisar(aba, 'nenhuma tem este nome')
    await aba.esperar(
      (t) => document.querySelector('.painel-tabela').innerText.includes(t),
      rotulos.vazio,
    )
    assert.equal(await aba.rodar(() => document.querySelector('.de-fora')), null)
  })
}

naAba('a number struck out at the top opens its receipt', CELULAR, async (aba) => {
  await aba.abrir('/en/')
  await aba.tocar('.chave [data-qual=ingenua]')
  await emLeitura(aba, 'ingenua', linhaDe(CAMPEA))
  await aba.tocar('.chave [data-qual=conferida]')
  await emLeitura(aba, 'conferida', linhaDe(PRIMEIRA))
  await aba.tocar('.caidos a')
  const recibo = await aba.esperar(reciboNaTela)
  assert.equal(recibo.empresa, CAMPEA.nome)
  await aba.tecla('Escape')
  await aba.esperar(() => !document.querySelector('dialog'))
  // The focus goes back to the number in the list, and not to its row, 300 rows down.
  const naLista = () => ({
    foco: document.activeElement.closest('.caidos') !== null,
    rolado: document.querySelector('.painel-tabela').scrollTop,
  })
  assert.deepEqual(await aba.rodar(naLista), { foco: true, rolado: 0 })
  // Also in a browser that does not focus a link that was tapped, which is Safari: there
  // the `dialog` has nobody to give the focus back to.
  await aba.rodar(() => {
    document.activeElement.blur()
    document.querySelector('.caidos a').click()
  })
  await aba.esperar(reciboNaTela)
  await aba.tecla('Escape')
  await aba.esperar(() => !document.querySelector('dialog'))
  assert.deepEqual(await aba.rodar(naLista), { foco: true, rolado: 0 })
})

for (const pagina of PAGINAS) {
  naAba(`${pagina} the headline says the numbers of the data`, NOTEBOOK, async (aba) => {
    await aba.abrir(pagina)
    const achado = manchete(empresas)
    assert.ok(achado, 'the data no longer supports the headline: look at the page without it')
    const [titulo, subtitulo] = await aba.rodar(() => [
      document.querySelector('h1').textContent,
      document.querySelector('h1 + p').textContent,
    ])
    assert.ok(titulo.includes(String(empresas.length)), titulo)
    assert.ok(titulo.includes(`R$ ${FORMATOS[pagina].porExtenso(achado.prejuizo)}`), titulo)
    const porcento = new Intl.NumberFormat(await aba.rodar(() => document.documentElement.lang), {
      style: 'percent',
      minimumFractionDigits: 1,
    }).format(achado.retorno)
    assert.ok(subtitulo.includes(porcento), `${subtitulo} without ${porcento}`)
    // Whose it is, and the number opens the receipt that proves it.
    assert.ok(subtitulo.includes(achado.campea.nome), subtitulo)
    const link = await aba.rodar(() => {
      const a = document.querySelector('h1 + p a')
      return [a.textContent, a.hash]
    })
    assert.deepEqual(link, [porcento, enderecoDoRecibo(achado.campea, RETORNO)])
    assert.ok(!/[{}]/.test(titulo + subtitulo))
  })
}

for (const pagina of PAGINAS) {
  naAba(`${pagina} a shared link shows the card of its language`, NOTEBOOK, async (aba) => {
    await aba.abrir(pagina)
    const { cartoes, numero, medida } = await aba.rodar(async () => {
      const meta = (nome) =>
        document.querySelector(`meta[property="${nome}"], meta[name="${nome}"]`)?.content
      // Of the address the page gives to who asks, the part that is served here.
      const { pathname } = new URL(meta('og:image'))
      const imagem = await createImageBitmap(await (await fetch(pathname)).blob())
      return {
        cartoes: ['og:image', 'twitter:image'].map((n) => [meta(n), meta(`${n}:alt`)]),
        numero: document.querySelector('h1 + p').textContent.match(/[\d.,]+%/)[0],
        medida: [imagem.width, imagem.height],
      }
    })
    assert.deepEqual(medida, [1200, 630])
    const { og } = { ...lerJson('site.json').meta, ...lerJson(`.${pagina}site.json`).meta }
    for (const [endereco, alt] of cartoes) {
      assert.equal(endereco, `${lerJson('site.json').meta.urlBase}${og.caminho}`)
      // The number of the headline, and not one written next to an old picture.
      assert.ok(alt.includes(numero), alt)
    }
  })

  naAba(`${pagina} the footer goes to the code`, CELULAR, async (aba) => {
    await aba.abrir(pagina)
    const { codigo } = lerJson(`.${pagina}site.json`).navegacao
    const link = () => {
      const a = document.querySelector('footer a')
      return [a.textContent, a.href]
    }
    assert.deepEqual(await aba.rodar(link), [codigo, lerJson('site.json').meta.repositorio])
  })
}

// ── the keyboard ──────────────────────────────────────────────────────────

naAba('Tab and Enter sort every column, both ways', NOTEBOOK, async (aba) => {
  await aba.abrir('/en/')
  await aba.rodar(() => document.querySelector('input[type=search]').focus())
  await aba.tecla('Tab') // the invitation to the other reading
  assert.equal(await aba.rodar(() => document.activeElement.className), 'convite')
  await aba.tecla('Tab') // the panel, that scrolls with the arrows
  const colunas = await aba.rodar(() => document.querySelectorAll('.tabela thead th').length)
  assert.equal(colunas, 8)
  const primeiros = new Set()
  for (let n = 0; n < colunas; n++) {
    await aba.tecla('Tab')
    const ordem = []
    for (let vez = 0; vez < 2; vez++) {
      await aba.tecla('Enter')
      const agora = await aba.rodar((i) => {
        const th = document.activeElement.closest('th')
        const ordenadas = [...document.querySelectorAll('.tabela th[aria-sort$=ending]')]
        return {
          coluna: th?.cellIndex,
          ordem: th?.ariaSort,
          soEsta: ordenadas.length === 1 && ordenadas[0] === th,
          primeira: document.querySelector('.tabela tbody tr').innerText,
          i,
        }
      }, n)
      assert.equal(agora.coluna, n)
      assert.ok(agora.soEsta)
      ordem.push(agora.ordem)
      primeiros.add(agora.primeira)
    }
    assert.deepEqual(ordem.toSorted(), ['ascending', 'descending'], `column ${n}`)
  }
  // It is the rows that changed, and not only the arrow.
  assert.ok(primeiros.size > colunas, `${primeiros.size} different first rows`)
})

naAba(
  'the numbers are one stop of Tab, and the arrows walk through them',
  NOTEBOOK,
  async (aba) => {
    await aba.abrir('/')
    await aba.rodar(() => [...document.querySelectorAll('.tabela thead button')].at(-1).focus())
    await aba.tecla('Tab')
    const em = (linha, coluna) => enderecoDoRecibo(POR_RECEITA.at(linha), coluna)
    assert.equal(await aba.rodar(focoEm), em(0, 'receita'))
    for (const [tecla, chega, modificador] of [
      ['ArrowRight', em(0, 'margemLiquida')],
      ['ArrowDown', em(1, 'margemLiquida')],
      ['End', em(1, 'crescimentoDeReceita')],
      ['ArrowRight', em(1, 'crescimentoDeReceita')],
      ['ArrowUp', em(0, 'crescimentoDeReceita')],
      ['ArrowUp', em(0, 'crescimentoDeReceita')],
      ['Home', em(0, 'receita')],
      ['PageDown', em(10, 'receita')],
      ['PageUp', em(0, 'receita')],
      ['ArrowLeft', em(0, 'receita')],
      ['End', em(-1, 'crescimentoDeReceita'), 2],
      ['Home', em(0, 'receita'), 2],
    ]) {
      await aba.tecla(tecla, modificador)
      assert.equal(await aba.rodar(focoEm), chega, tecla)
    }
    // Row by row, up and down a whole screen, the focused number comes out from under the
    // head and from over the hint: its corners are its own, and not of something on top.
    const descoberto = () => {
      const { left, right, top, bottom } = document.activeElement.getBoundingClientRect()
      return [
        [left + 4, top + 4],
        [right - 4, bottom - 4],
      ].every((canto) => document.activeElement.contains(document.elementFromPoint(...canto)))
    }
    await aba.tecla('PageDown')
    await aba.tecla('PageDown')
    for (const tecla of ['ArrowUp', 'ArrowDown']) {
      for (let n = 0; n < 16; n++) {
        await aba.tecla(tecla)
        assert.ok(await aba.rodar(descoberto), `${tecla} ${n + 1}`)
      }
    }

    // How to do it is said to whoever is doing it, and only then.
    const dica = () => getComputedStyle(document.querySelector('.dica')).visibility
    assert.equal(await aba.rodar(dica), 'visible')

    await aba.tecla('Home', 2)
    await aba.tecla(' ')
    assert.equal((await aba.esperar(reciboNaTela)).titulo, 'Receita')
    await aba.tecla('ArrowRight')
    await aba.tecla('Enter')
    const recibo = await aba.esperar(reciboNaTela)
    assert.equal(recibo.titulo, 'Margem líquida')
    // Beside the table the focus stays on the number, to go on to the next one.
    assert.equal(await aba.rodar(focoEm), em(0, 'margemLiquida'))
    // One stop for two thousand links: the next Tab leaves the table, and then gets to the paper.
    await aba.tecla('Tab')
    assert.ok(await aba.rodar(() => !document.activeElement.closest('.tabela')))
    assert.equal(await aba.rodar(dica), 'hidden')
    // The two links of the line of provenance, the source and the weekly check, on the way.
    const { procedencia } = TEXTOS['/']
    for (const texto of [procedencia.fonteNome, procedencia.conferencia.texto]) {
      assert.equal(await aba.rodar(() => document.activeElement.textContent), texto)
      await aba.tecla('Tab')
    }
    assert.ok(await aba.rodar(() => document.activeElement.closest('.papel') !== null))
  },
)

naAba(
  'on a phone the receipt opens over the page and gives the focus back',
  CELULAR,
  async (aba) => {
    await aba.abrir('/en/')
    const [daReceita, chave] = ['receita', RETORNO].map((c) => enderecoDoRecibo(COMPLETA, c))
    await aba.rodar((c) => document.querySelector(`a[href="${c}"]`).focus(), daReceita)
    await aba.tecla('ArrowRight') // to the only other one on the screen
    assert.equal(await aba.rodar(focoEm), chave)
    await aba.tecla('Enter')
    const recibo = await aba.esperar(reciboNaTela)
    assert.equal(recibo.naCaixa, true)
    assert.ok(recibo.valor.startsWith(escrito('/en/', COMPLETA, RETORNO)), recibo.valor)
    // The focus is inside and stays inside, all the way around.
    for (let n = 0; n < 8; n++) {
      await aba.tecla('Tab')
      const dentro = await aba.rodar(
        () =>
          document.activeElement === document.body || !!document.activeElement.closest('dialog'),
      )
      assert.ok(dentro, `Tab ${n + 1} left the receipt`)
    }
    await aba.tecla('Escape')
    await aba.esperar(() => !document.querySelector('dialog') && location.hash === '')
    assert.equal(await aba.rodar(focoEm), chave)
  },
)

// ── the phone ─────────────────────────────────────────────────────────────

for (const pagina of PAGINAS) {
  naAba(
    `${pagina} the first screen of a phone has five companies with their numbers`,
    CELULAR,
    async (aba) => {
      await aba.abrir(pagina)
      const naTela = () =>
        [...document.querySelectorAll('.tabela tbody tr')]
          .filter((tr) => tr.checkVisibility() && tr.getBoundingClientRect().bottom <= innerHeight)
          .map((tr) =>
            [...tr.querySelectorAll('a')]
              .filter((a) => {
                const { left, right } = a.getBoundingClientRect()
                return a.checkVisibility() && left >= 0 && right <= innerWidth
              })
              .map((a) => a.textContent),
          )
      const conferir = async (como) => {
        const linhas = await aba.rodar(naTela)
        assert.ok(linhas.length >= 5, `only ${linhas.length} companies ${como}`)
        for (const numeros of linhas) assert.equal(numeros.length, 2)
      }
      // A notice is one more line on its row. With the two the first five had in December 2026
      // they fit. Between February and April the biggest companies have filed the new year and
      // the others have not, each has a notice more, and four fit: that is the season, and not
      // a page that got taller. The page is measured by the same rows without any.
      const avisos = await aba.rodar(
        () => document.querySelectorAll('.tabela tbody tr:nth-child(-n + 5) .linha-aviso').length,
      )
      if (avisos <= 2) await conferir('as it is')
      await aba.rodar(() => {
        for (const aviso of document.querySelectorAll('.linha-aviso')) aviso.style.display = 'none'
      })
      await conferir('without notices')
    },
  )
}

/** A swipe up, from one height of the screen to another, by one finger. */
const deslizar = async (aba, de, ate) => {
  const toque = (type, y) =>
    aba.pedir('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 195, y }] : [] })
  await toque('touchStart', de)
  for (let y = de - 40; y >= ate; y -= 40) await toque('touchMove', y)
  await toque('touchEnd')
}

for (const pagina of PAGINAS) {
  naAba(
    `${pagina} a thumb on the table goes past it, to the rest of the page`,
    CELULAR,
    async (aba) => {
      await aba.abrir(pagina)
      // In the lower half, where a thumb is, and where the table is on the first screen. As a
      // box of its own it kept every one of these swipes to itself.
      const parada = () => scrollY
      for (let n = 0; n < 5; n++) {
        const antes = await aba.rodar(parada)
        await deslizar(aba, 750, 250)
        await aba.esperar((y) => scrollY > y + 200, antes)
      }
      const altura = await aba.rodar(
        () => document.querySelector('#data').getBoundingClientRect().top + scrollY,
      )
      assert.ok(altura < 844 * 12, `the files are ${altura}px down`)
    },
  )
}

naAba(
  'on a phone the first rows come alone, and the others when asked for',
  CELULAR,
  async (aba) => {
    await aba.abrir('/en/')
    const naTela = () => {
      const linhas = [...document.querySelectorAll('.tabela tbody tr')]
      return {
        quantas: linhas.filter((l) => l.checkVisibility()).length,
        botao: document.querySelector('.mostrar')?.checkVisibility() ?? false,
      }
    }
    assert.deepEqual(await aba.rodar(naTela), { quantas: 20, botao: true })
    // The head follows the page, under the bar of the site.
    await aba.rodar(() => scrollTo(0, 1000))
    const cabeca = () => [
      Math.round(document.querySelector('.tabela thead th').getBoundingClientRect().top),
      Math.round(document.querySelector('.cabecalho-fixo').getBoundingClientRect().bottom),
    ]
    const [topo, barra] = await aba.rodar(cabeca)
    assert.equal(topo, barra)

    const antes = await aba.rodar(() => {
      document.querySelector('.mostrar').scrollIntoView({ block: 'center' })
      return scrollY
    })
    await aba.tocar('.mostrar')
    assert.deepEqual(await aba.rodar(naTela), { quantas: empresas.length, botao: false })
    // Where the button was there is the first of the new ones, with the focus.
    assert.equal(await aba.rodar(focoEm), enderecoDoRecibo(POR_RECEITA[20], 'receita'))
    assert.equal(await aba.rodar(() => scrollY), antes)
  },
)

naAba('a receipt of a row the phone was not showing leaves one at it', CELULAR, async (aba) => {
  const longe = enderecoDoRecibo(COMPLETAS.at(60), 'receita')
  await aba.abrir(`/${longe}`)
  await aba.esperar(reciboNaTela)
  await aba.tocar('.papel-fechar')
  await aba.esperar(() => !document.querySelector('dialog'))
  assert.equal(await aba.rodar(focoEm), longe)
  // Whole, and not under the head that is stuck to the top.
  const livre = () => {
    const { top, bottom } = document.activeElement.getBoundingClientRect()
    const cabeca = document.querySelector('.tabela thead th').getBoundingClientRect().bottom
    return top >= cabeca && bottom <= innerHeight
  }
  assert.ok(await aba.rodar(livre))
  // Nor with the arrows, up a whole screen: this layout is also a computer zoomed in.
  for (let n = 0; n < 16; n++) {
    await aba.tecla('ArrowUp')
    assert.ok(await aba.rodar(livre), `ArrowUp ${n + 1}`)
  }
})

naAba('on a phone a tap sorts, opens, closes, and picks the indicator', CELULAR, async (aba) => {
  await aba.abrir('/')
  const primeira = () => document.querySelector('.tabela tbody a').hash
  await aba.tocar('.tabela thead th:nth-child(5) button')
  await aba.esperar(() => document.querySelector('th:nth-child(5)').ariaSort === 'descending')
  assert.equal(await aba.rodar(primeira), enderecoDoRecibo(PRIMEIRA, 'receita'))

  // Another indicator: it takes the column and the order with it, and only two are shown.
  await aba.tocar('.escolha label:nth-of-type(1)')
  await aba.esperar(() => document.querySelector('th:nth-child(3)').ariaSort === 'descending')
  const naTela = await aba.rodar(() =>
    [...document.querySelectorAll('.tabela thead th')]
      .filter((th) => th.checkVisibility())
      .map((th) => th.cellIndex),
  )
  assert.deepEqual(naTela, [0, 1, 2])

  const chave = await aba.rodar(primeira)
  const passo = () => window.navigation.currentEntry.index
  const antes = await aba.rodar(passo)
  await aba.tocar(`a[href="${chave}"]`)
  assert.equal((await aba.esperar(reciboNaTela)).naCaixa, true)
  // Back closes it, which is how things close on a phone...
  await aba.rodar(() => history.back())
  await aba.esperar(() => !document.querySelector('dialog'))
  // ...and so does the button, without leaving a step behind.
  await aba.tocar(`a[href="${chave}"]`)
  await aba.esperar(reciboNaTela)
  await aba.tocar('.papel-fechar')
  await aba.esperar(() => !document.querySelector('dialog') && location.hash === '')
  assert.equal(await aba.rodar(passo), antes)
})

naAba(
  'a receipt that came with the address closes without leaving the site',
  CELULAR,
  async (aba) => {
    const chave = enderecoDoRecibo(COMPLETA, 'receita')
    await aba.abrir(`/${chave}`)
    await aba.esperar(reciboNaTela)
    await aba.tocar('.papel-fechar')
    await aba.esperar(() => !document.querySelector('dialog') && location.hash === '')
    assert.equal(await aba.rodar(focoEm), chave)
    assert.equal(await aba.rodar(() => location.pathname), `${PASTA}/`)
  },
)

naAba(
  'a receipt asked for beside the table closes well after the window narrows',
  NOTEBOOK,
  async (aba) => {
    await aba.abrir('/')
    await aba.tocar(`a[href="${enderecoDoRecibo(COMPLETA, 'receita')}"]`)
    assert.equal((await aba.esperar(reciboNaTela)).naCaixa, false)
    await aba.pedir('Emulation.setDeviceMetricsOverride', {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    })
    assert.equal((await aba.esperar(reciboNaTela)).naCaixa, true)
    // Beside the table it left no step in the history: going back would leave the site.
    await aba.tocar('.papel-fechar')
    await aba.esperar(() => !document.querySelector('dialog') && location.hash === '')
    assert.equal(await aba.rodar(() => location.pathname), `${PASTA}/`)
  },
)

naAba('a click does not move the table under the finger of who clicked', NOTEBOOK, async (aba) => {
  await aba.abrir('/')
  const rolado = () => document.querySelector('.painel-tabela').scrollTop
  await aba.rodar(() => {
    document.querySelector('.painel-tabela').scrollTop = 400
  })
  // Whichever is in the middle of the panel now.
  const chave = await aba.rodar(() => {
    const { left, right, top, bottom } = document
      .querySelector('.painel-tabela')
      .getBoundingClientRect()
    return document
      .elementFromPoint((left + right) / 2, (top + bottom) / 2)
      .closest('tr')
      .querySelector('a').hash
  })
  await aba.tocar(`a[href="${chave}"]`)
  await aba.esperar(reciboNaTela)
  assert.equal(await aba.rodar(rolado), 400)
})

// ── the two languages ─────────────────────────────────────────────────────

naAba('the English page has no Portuguese but names and filed labels', NOTEBOOK, async (aba) => {
  await aba.abrir('/en/')
  assert.equal(await aba.rodar(() => document.documentElement.lang), 'en')
  // Every string of the Portuguese page that is not also the English one.
  const folhas = (v) => (typeof v === 'string' ? [v] : Object.values(v).flatMap(folhas))
  const ingles = new Set([...folhas(TEXTOS['/en/']), ...folhas(lerJson('en', 'site.json'))])
  const portugues = [...folhas(TEXTOS['/']), ...folhas(lerJson('site.json').home)].filter(
    (t) => t.length > 3 && !ingles.has(t),
  )
  assert.ok(portugues.length > 100)
  // Both readings are in the page at once, and what one hides is looked at here too.
  const suspeitos = async () => {
    const textos = await aba.rodar(textosForaDoPortugues)
    return textos.filter(
      (t) =>
        /[ãõçáéíóúâêôà]/i.test(t.replaceAll('São Paulo', '').replaceAll('Português', '')) ||
        portugues.some((p) => t === p || (p.length > 12 && t.includes(p))) ||
        // A decimal comma: 22,2%.
        /\d,\d{1,2}(?!\d)/.test(t),
    )
  }
  assert.deepEqual(await suspeitos(), [])
  // The receipts bring texts the table does not have: one of each kind of column, one
  // refused, one with another scale, one with another chart of accounts.
  const en = TEXTOS['/en/']
  const com = (campo, valor) => (c) =>
    TODAS_AS_COLUNAS.some((coluna) => celulaDe(c, coluna)[campo] === valor)
  const casos = [
    ...TODAS_AS_COLUNAS.map((coluna) => [COMPLETA, coluna, '']),
    // One of each thing a receipt can say, in whoever has it today.
    ...[
      ...en.semNumero.motivos.map((m) => ['motivo', m.chave, m.texto]),
      ...en.foraDaOrdem.alertas.map((a) => ['alerta', a.chave, a.texto]),
      ...en.correcoes.map((c) => ['correcao', c.chave, c.texto]),
      ...en.ressalvas.lista.map((r) => ['ressalva', r.chave, r.texto]),
    ].flatMap(([campo, valor, texto]) => {
      const c = POR_RECEITA.find(com(campo, valor))
      if (!c) return []
      return [[c, TODAS_AS_COLUNAS.find((coluna) => celulaDe(c, coluna)[campo] === valor), texto]]
    }),
  ]
  assert.ok(casos.length > TODAS_AS_COLUNAS.length + 5)
  const fimIgnorado = empresas.find((c) => c.fimIgnorado.length)
  if (fimIgnorado) casos.push([fimIgnorado, 'receita', 'gives no end of listing'])
  for (const [companhia, coluna, traz] of casos) {
    const chave = enderecoDoRecibo(companhia, coluna)
    await abrirRecibo(aba, chave)
    const papel = await aba.rodar(() => document.querySelector('.papel').innerText)
    assert.ok(papel.replace(/\s+/g, ' ').toLowerCase().includes(traz.toLowerCase()), chave)
    assert.deepEqual(await suspeitos(), [], chave)
  }
})

naAba('each page links to the other, and an open receipt goes along', NOTEBOOK, async (aba) => {
  await aba.abrir(`/${enderecoDoRecibo(COMPLETA, 'liquidezCorrente')}`)
  const emPortugues = await aba.esperar(reciboNaTela)
  await aba.tocar('header nav a')
  await aba.esperar(() => document.documentElement?.lang === 'en')
  const emIngles = await aba.esperar(reciboNaTela)
  assert.equal(emIngles.empresa, emPortugues.empresa)
  assert.equal(emIngles.titulo, 'Current ratio')
  assert.equal(emIngles.valor, emPortugues.valor.replace(',', '.'))
  await aba.tocar('header nav a')
  await aba.esperar(() => document.documentElement?.lang === 'pt-BR')
  assert.deepEqual(await aba.esperar(reciboNaTela), emPortugues)
})

test('a wrong address gets a page that says so in both languages', { skip: pular }, async () => {
  const aba = await chrome.aba(CELULAR)
  await aba.ir(`${site.endereco}/en/nada`)
  const links = await aba.rodar(() =>
    [...document.querySelectorAll('main a')].map((a) => [a.closest('[lang]').lang, a.pathname]),
  )
  assert.deepEqual(links, [
    ['pt-BR', `${PASTA}/`],
    ['en', `${PASTA}/en/`],
  ])
  await aba.fechar()
})

// ── the files ─────────────────────────────────────────────────────────────

for (const pagina of PAGINAS) {
  naAba(`${pagina} the files are there, with the numbers of the page`, NOTEBOOK, async (aba) => {
    await aba.abrir(pagina)
    const { linhas, arquivos } = await aba.rodar(async () => {
      const links = [...document.querySelectorAll('#data a')].map((a) => a.pathname)
      return {
        linhas: [...document.querySelectorAll('.tabela tbody tr')].map((tr) => [
          tr.querySelector('.linha-nome').textContent,
          tr.querySelectorAll('.sem-numero').length,
        ]),
        arquivos: Object.fromEntries(
          await Promise.all(links.map(async (l) => [l, await (await fetch(l)).text()])),
        ),
      }
    })
    assert.deepEqual(Object.keys(arquivos), [
      `${PASTA}/data/empresas.csv`,
      `${PASTA}/data/empresas.json`,
      `${PASTA}/data/datapackage.json`,
    ])
    const [csv, json, pacote] = Object.values(arquivos)
    const [cabeca, ...registros] = csv.trimEnd().split('\r\n')
    const publicado = JSON.parse(json)
    assert.equal(registros.length, linhas.length)
    assert.equal(publicado.esquema, 1)
    assert.match(publicado.licenca, /^ODbL/)
    assert.equal(publicado.empresas.length + publicado.foraDoConjunto.length, publicado.entregues)
    assert.deepEqual(
      JSON.parse(pacote).resources[0].schema.fields.map((c) => c.name),
      cabeca.split(','),
    )
    // Company by company, in the order of the table, a blank for each cell with no number.
    linhas.forEach(([nome, brancos], n) => {
      const empresa = publicado.empresas[n]
      assert.equal(empresa.nome, nome)
      const celulas = [{ valor: empresa.receita }, ...Object.values(empresa.indicadores)]
      assert.equal(celulas.filter((c) => c.valor === null).length, brancos, nome)
      assert.ok(registros[n].startsWith(`${empresa.cnpj},`), nome)
      assert.match(empresa.entrega.link, /^https:/)
    })
  })
}

// ── for everybody ─────────────────────────────────────────────────────────

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const examinar = async (aba) => {
  await aba.rodar(`${AXE};1`)
  return aba.rodar(async () => {
    const { violations } = await window.axe.run(document, { resultTypes: ['violations'] })
    return violations.map((v) => `${v.impact} ${v.id}: ${v.nodes[0].html.slice(0, 200)}`)
  })
}

for (const pagina of PAGINAS) {
  for (const tela of [CELULAR, NOTEBOOK]) {
    naAba(
      `${pagina} axe finds nothing at ${tela.largura}, in both readings and with a receipt`,
      tela,
      async (aba) => {
        await aba.abrir(pagina)
        assert.deepEqual(await examinar(aba), [])
        await aba.tocar('.chave [data-qual=ingenua]')
        await emLeitura(aba, 'ingenua', linhaDe(CAMPEA))
        assert.deepEqual(await examinar(aba), [], 'in the naive reading')
        await aba.tocar('.chave [data-qual=conferida]')
        await emLeitura(aba, 'conferida', linhaDe(PRIMEIRA))
        await abrirRecibo(aba, enderecoDoRecibo(RECUSADA, RETORNO))
        assert.deepEqual(await examinar(aba), [], 'with a receipt open')
        await aba.rodar((codigo) => {
          location.hash = `#${codigo}/receita`
        }, BANCO.codigos[0])
        await aba.esperar(() => document.querySelector('.papel .de-fora-link') !== null)
        assert.deepEqual(await examinar(aba), [], 'with the receipt of nobody')
        await aba.rodar(() => {
          location.hash = ''
        })
        await aba.esperar(() => !document.querySelector('dialog'))
        await pesquisar(aba, BANCO.nome)
        await aba.esperar(() => document.querySelector('.de-fora') !== null)
        assert.deepEqual(await examinar(aba), [], 'with a search for who is not there')
      },
    )
  }
}

naAba('nothing sticks out of the side of the page, at any width', NOTEBOOK, async (aba) => {
  // The longest one there is: a rate with two filings, and what was left out of it.
  const longo = POR_RECEITA.find((c) => c.indicadores.crescimentoDeReceita.correcao) ?? COMPLETA
  await aba.abrir(`/${enderecoDoRecibo(longo, 'crescimentoDeReceita')}`)
  for (const width of [1920, 1440, 1360, 1024, 820, 640, 390, 320]) {
    await aba.pedir('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })
    // The receipt follows the window: beside the table, and over the page when it narrows.
    assert.equal((await aba.esperar(reciboNaTela)).naCaixa, width < 1360, `at ${width}`)
    const sobra = await aba.rodar(() => document.documentElement.scrollWidth - innerWidth)
    assert.equal(sobra, 0, `${sobra}px at ${width}`)
    // A row with a fraction of a pixel loses the rule under it once it has moved.
    const quebradas = await aba.rodar(
      () =>
        [...document.querySelectorAll('.tabela tr')]
          .map((tr) => tr.getBoundingClientRect().height)
          .filter((altura) => altura % 1 !== 0).length,
    )
    assert.equal(quebradas, 0, `${quebradas} rows with a fraction of a pixel at ${width}`)
    // Where the columns do not fit, the edge says there is more. An observer says it, in its
    // own turn after the window changed: waited for, and not read in the middle.
    await aba.esperar(() => {
      const painel = document.querySelector('.painel-tabela')
      const cabe = painel.scrollWidth <= painel.clientWidth + 1
      return painel.parentElement.hasAttribute('data-mais') === !cabe
    })
  }
})

for (const pagina of PAGINAS) {
  naAba(
    `${pagina} on a small phone no number of any column goes past the frame`,
    { largura: 320, altura: 700 },
    async (aba) => {
      await aba.abrir(pagina)
      for (const width of [320, 360, 390]) {
        await aba.pedir('Emulation.setDeviceMetricsOverride', {
          width,
          height: 700,
          deviceScaleFactor: 1,
          mobile: true,
        })
        await aba.esperar((w) => innerWidth === w, width)
        for (const qual of ['conferida', 'ingenua']) {
          await aba.tocar(`.chave [data-qual=${qual}]`)
          await aba.esperar((q) => document.querySelector('.quadro').dataset.ordem === q, qual)
          for (let n = 1; n <= TEXTOS[pagina].lista.length; n++) {
            await aba.tocar(`.escolha label:nth-of-type(${n})`)
            await aba.esperar(
              (i) => document.querySelector(`.escolha label:nth-of-type(${i}) :checked`) !== null,
              n,
            )
            const passou = await aba.rodar(() => {
              const painel = document.querySelector('.painel-tabela')
              return painel.scrollWidth - painel.clientWidth
            })
            assert.equal(passou, 0, `${passou}px at ${width}, column ${n}, ${qual}`)
          }
        }
      }
    },
  )
}

naAba(
  'at 1920 the receipt is whole on the first screen, beside the table',
  MONITOR,
  async (aba) => {
    await aba.abrir('/en/')
    await aba.esperar(reciboNaTela)
    const { fim, altura } = await aba.rodar(() => ({
      fim: document.querySelector('aside .papel').getBoundingClientRect().bottom,
      altura: innerHeight,
    }))
    assert.ok(fim <= altura, `it ends at ${fim}`)
  },
)

naAba(
  'who asked for less movement gets the receipt with none',
  { ...NOTEBOOK, movimento: false },
  async (aba) => {
    await aba.abrir('/')
    await abrirRecibo(aba, enderecoDoRecibo(COMPLETA, 'receita'))
    const animacao = () => getComputedStyle(document.querySelector('.impressora')).animationName
    assert.equal(await aba.rodar(animacao), 'none')
    await aba.pedir('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
    })
    assert.equal(await aba.rodar(animacao), 'imprimir')
  },
)

naAba(
  'who asked for less movement gets the new order at once',
  { ...NOTEBOOK, movimento: false },
  async (aba) => {
    await aba.abrir('/')
    // In the same turn of the browser: no stroke to wait for and no row on its way.
    const trocar = (qual) =>
      aba.rodar(
        `(async () => { document.querySelector('.chave [data-qual=${qual}] input').click();
          await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)));
          return (${naTabela})('${RETORNO}') })()`,
      )
    const ingenua = await trocar('ingenua')
    assert.ok(ingenua.primeira.startsWith(linhaDe(CAMPEA)))
    assert.equal(ingenua.andando, false)
    const conferida = await trocar('conferida')
    assert.ok(conferida.primeira.startsWith(linhaDe(PRIMEIRA)))
    assert.equal(conferida.andando, false)
  },
)

naAba(
  'without JavaScript there are all the rows and one receipt',
  { ...NOTEBOOK, script: false },
  async (aba) => {
    await aba.abrir('/en/')
    const { root } = await aba.pedir('DOM.getDocument', { depth: 0 })
    const quantos = async (selector) =>
      (await aba.pedir('DOM.querySelectorAll', { nodeId: root.nodeId, selector })).nodeIds.length
    assert.equal(await quantos('.tabela tbody tr'), empresas.length)
    assert.equal(await quantos('aside .papel ol li'), 2)
    // Checked, and saying so. The switch is off: a radio button moves with no JavaScript,
    // and would say "naive" over a table that is not.
    assert.equal(await quantos('.quadro[data-leitura=conferida][data-ordem=conferida]'), 1)
    assert.equal(await quantos('.chave[disabled] [data-qual=conferida] input[checked]'), 1)
    assert.equal(await quantos('.chave:enabled'), 0)
    assert.equal(await quantos('.tabela .riscado'), quantosRiscados(empresas))
    // What a screen reader goes by: the name of the table, of each column and of each row.
    assert.equal(await quantos('.tabela > caption'), 1)
    assert.equal(await quantos('.tabela thead th[scope=col] > button'), 8)
    assert.equal(await quantos('.tabela tbody th[scope=row]'), empresas.length)
  },
)
