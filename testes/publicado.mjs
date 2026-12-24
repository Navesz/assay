/**
 * THE GATE THAT LOOKS AT WHAT WAS PUBLISHED, and not at what was written.
 *
 * This site lives in a FOLDER — `navesz.github.io/assay` — and an absolute path
 * without that folder in front of it points outside it. What reading the `out/`
 * of 2026-09-08 showed, with the build green across the four steps of
 * `verificar`:
 *
 *   · `next/image` with `images.unoptimized` writes the `src` RAW. The header's
 *     logo came out at `/marca.svg`.
 *   · the manifest came out with `"start_url": "/"` and icons at
 *     `/icone-192.png`.
 *
 * Neither of the two is a compile, type or lint error: they are 404s on the
 * published site, and only whoever opens the page sees them. It is the same
 * class as rebar's badges, which spent weeks rendering as literal text because
 * the proof checked the NUMBER and never the PAGE.
 *
 * Hence the rule of this file, which runs AFTER `next build`:
 *
 *   every absolute path emitted into `out/` starts with the site's folder.
 *
 * And since 2026-12-24, when the page came to exist in two languages:
 *
 *   the versions of a page name each other. A `hreflang` that only one side declares is
 *   ignored by the search engine, and the English page would be shown to nobody.
 *
 * And since the list of who was left out became a file of its own:
 *
 *   no company that is not in the table is in the JavaScript. The browser loads the data
 *   whole, and one `import` in the wrong place puts back the 339 names nobody asked for,
 *   with every test green.
 *
 * Two proofs, like every rule in this house: `--provar` plants a document with
 * the defect and demands failure, and plants the right document and demands a
 * pass. Without the case that passes, a rule that failed everything would pass
 * for correct.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = fileURLToPath(new URL('..', import.meta.url))
const SAIDA = join(RAIZ, 'out')

/** The folder comes from the SAME `urlBase` `next.config.ts` derives `basePath` from. */
export function pastaDoSite(urlBase) {
  return new URL(urlBase).pathname.replace(/\/$/, '')
}

const ABSOLUTO = (valor) => valor.startsWith('/') && !valor.startsWith('//')

/**
 * The absolute paths in a document that do NOT start with the folder.
 *
 * Works for HTML — the `src`, `href` and `srcset` attributes — and for JSON,
 * where any string that looks like a path counts: that is how the manifest's
 * `start_url` and icons get in.
 */
export function caminhosForaDaPasta(texto, pasta, tipo) {
  const dentro = (v) => v === pasta || v.startsWith(`${pasta}/`)
  const candidatos = []

  if (tipo === 'json') {
    const recolher = (v) => {
      if (typeof v === 'string') candidatos.push(v)
      else if (Array.isArray(v)) v.forEach(recolher)
      else if (v && typeof v === 'object') Object.values(v).forEach(recolher)
    }
    recolher(JSON.parse(texto))
  } else {
    for (const [, valor] of texto.matchAll(/\b(?:src|href)="([^"]*)"/g)) candidatos.push(valor)
    // The brand mark on the receipt is a mask, and a mask is asked for by a style.
    for (const [, valor] of texto.matchAll(/\burl\((?:&quot;|["'])?([^"'&)]+)/g))
      candidatos.push(valor)
    // `srcset` is a comma-separated list of "path descriptor".
    for (const [, lista] of texto.matchAll(/\bsrcset="([^"]*)"/g))
      for (const item of lista.split(',')) candidatos.push(item.trim().split(/\s+/)[0] ?? '')
  }

  return [...new Set(candidatos.filter((v) => ABSOLUTO(v) && !dentro(v)))]
}

/**
 * What is wrong between the languages of the pages, one sentence per problem. A page is an
 * HTML with a canonical address; the 404 has none, and answers for no language.
 */
export function linguasQueNaoSeCitam(htmls) {
  const paginas = htmls.flatMap((html) => {
    const endereco = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1]
    if (!endereco) return []
    const citadas = [...html.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/gi)]
    return [
      {
        endereco,
        lingua: /<html lang="([^"]+)"/.exec(html)?.[1],
        citadas: new Map(citadas.map(([, lingua, para]) => [lingua, para])),
      },
    ]
  })
  if (!paginas.length) return ['nenhuma página tem endereço canônico']
  const problemas = []
  for (const { endereco, citadas } of paginas) {
    for (const outra of paginas) {
      if (citadas.get(outra.lingua) !== outra.endereco) {
        problemas.push(`${endereco} não cita ${outra.endereco} como "${outra.lingua}"`)
      }
    }
    if (!citadas.has('x-default')) problemas.push(`${endereco} não diz qual é a "x-default"`)
  }
  if (new Set(paginas.map((p) => p.lingua)).size !== paginas.length) {
    problemas.push('duas páginas na mesma língua')
  }
  return problemas
}

/** The CNPJs of `fora` that are in some of the scripts. */
export const deForaNoScript = (scripts, fora) =>
  fora.filter((cnpj) => scripts.some((script) => script.includes(cnpj)))

function scripts(pasta) {
  return readdirSync(pasta, { recursive: true })
    .filter((nome) => nome.endsWith('.js'))
    .map((nome) => readFileSync(join(pasta, nome), 'utf8'))
}

function documentos(pasta) {
  const achados = []
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) achados.push(...documentos(caminho))
    else if (/\.html$/.test(nome)) achados.push([caminho, 'html'])
    else if (/\.webmanifest$/.test(nome)) achados.push([caminho, 'json'])
  }
  return achados
}

// ── the two proofs ────────────────────────────────────────────────────────

const HTML_ERRADO = '<img src="/marca.svg"/><link rel="icon" href="/assay/marca.svg"/>'
const HTML_CERTO = '<img src="/assay/marca.svg"/><a href="https://cvm.gov.br">fonte</a>'
const HTML_MASCARA =
  '<span style="mask-image:url(/marca.svg)"></span><i style="mask:url(&quot;/assay/a.svg&quot;)">'
const JSON_ERRADO = '{"start_url":"/","icons":[{"src":"/icone-192.png"}]}'
const JSON_CERTO = '{"start_url":"/assay/","icons":[{"src":"/assay/icone-192.png"}]}'

const pagina = (lingua, caminho, citadas) =>
  `<html lang="${lingua}"><link rel="canonical" href="https://a.br${caminho}"/>` +
  Object.entries(citadas)
    .map(([l, c]) => `<link rel="alternate" hrefLang="${l}" href="https://a.br${c}"/>`)
    .join('')
const AS_DUAS = { 'pt-BR': '/', en: '/en/', 'x-default': '/en/' }
const PT = pagina('pt-BR', '/', AS_DUAS)
const EN = pagina('en', '/en/', AS_DUAS)

function provar() {
  const casos = [
    ['html com máscara que reprova', HTML_MASCARA, 'html', ['/marca.svg']],
    ['html que reprova', HTML_ERRADO, 'html', ['/marca.svg']],
    ['html que aprova', HTML_CERTO, 'html', []],
    ['json que reprova', JSON_ERRADO, 'json', ['/', '/icone-192.png']],
    ['json que aprova', JSON_CERTO, 'json', []],
  ]
  const deLinguas = [
    ['duas línguas que se citam', [PT, EN, '<html lang="pt-BR">'], 0],
    ['a inglesa que não cita a outra', [PT, pagina('en', '/en/', { en: '/en/' })], 2],
    ['página nenhuma', ['<html lang="pt-BR">'], 1],
    ['a inglesa que se diz portuguesa', [PT, pagina('pt-BR', '/en/', AS_DUAS)], 3],
  ]
  let quebrou = false
  const deScripts = [
    ['script com uma companhia de fora', ['x=1', 'y="11.111.111/0001-11"'], 1],
    ['script só com quem está na tabela', ['y="22.222.222/0001-22"'], 0],
  ]
  for (const [nome, textos, quantos] of deScripts) {
    const bate = deForaNoScript(textos, ['11.111.111/0001-11']).length === quantos
    console.log(`  ${bate ? '✓' : '✗'} ${nome}`)
    if (!bate) quebrou = true
  }
  for (const [nome, htmls, quantos] of deLinguas) {
    const problemas = linguasQueNaoSeCitam(htmls)
    const bate = problemas.length === quantos
    console.log(`  ${bate ? '✓' : '✗'} ${nome}${bate ? '' : ` — ${problemas.join('; ')}`}`)
    if (!bate) quebrou = true
  }
  for (const [nome, texto, tipo, esperado] of casos) {
    const obtido = caminhosForaDaPasta(texto, '/assay', tipo)
    const bate = JSON.stringify(obtido) === JSON.stringify(esperado)
    console.log(
      `  ${bate ? '✓' : '✗'} ${nome}${bate ? '' : ` — esperava ${esperado}, veio ${obtido}`}`,
    )
    if (!bate) quebrou = true
  }
  return quebrou ? 1 : 0
}

// ── the gate ──────────────────────────────────────────────────────────────

function verificar() {
  const { meta } = JSON.parse(readFileSync(join(RAIZ, 'conteudo', 'site.json'), 'utf8'))
  const pasta = pastaDoSite(meta.urlBase)

  // A site at the root of a domain: there is no folder, and the rule does not
  // apply. This is rebar's `na()` — it leaves the denominator instead of turning
  // into a free green.
  if (!pasta) {
    console.log('publicado · n/a — o site mora na raiz do domínio')
    return 0
  }

  const achados = []
  for (const [caminho, tipo] of documentos(SAIDA)) {
    const fora = caminhosForaDaPasta(readFileSync(caminho, 'utf8'), pasta, tipo)
    if (fora.length) achados.push([relative(RAIZ, caminho), fora])
  }

  if (achados.length) {
    console.error(`publicado · ✗ caminho absoluto fora de ${pasta}:`)
    for (const [arquivo, fora] of achados) console.error(`  ${arquivo}: ${fora.join(', ')}`)
    console.error(
      '\nO build passa e a página publicada dá 404. Passe o caminho por `naPasta`\n' +
        'em `conteudo/carregar.ts`.',
    )
    return 1
  }

  console.log(`publicado · ✓ todo caminho absoluto começa em ${pasta}`)

  const htmls = documentos(SAIDA).filter(([, tipo]) => tipo === 'html')
  const problemas = linguasQueNaoSeCitam(htmls.map(([caminho]) => readFileSync(caminho, 'utf8')))
  if (problemas.length) {
    console.error(`publicado · ✗ as línguas não se citam:\n  ${problemas.join('\n  ')}`)
    return 1
  }
  console.log('publicado · ✓ cada língua cita a outra')

  const lerDados = (nome) => JSON.parse(readFileSync(join(RAIZ, 'conteudo', nome), 'utf8'))
  // A new set of numbers under the date of the old one is a page no search engine reads again.
  const datas = [...readFileSync(join(SAIDA, 'sitemap.xml'), 'utf8').matchAll(/<lastmod>([^<]+)/g)]
  const { coletadoEm } = lerDados('empresas.json')
  if (!datas.length || datas.some(([, data]) => data.slice(0, 10) < coletadoEm)) {
    console.error(`publicado · ✗ o sitemap diz uma data anterior à dos dados, ${coletadoEm}`)
    return 1
  }
  console.log('publicado · ✓ o sitemap não é mais velho que os dados')

  const baixados = scripts(join(SAIDA, '_next', 'static'))
  // The same search has to find who IS in the table: one that finds nobody proves nothing.
  const [{ cnpj: daTabela }] = lerDados('empresas.json').empresas
  if (!deForaNoScript(baixados, [daTabela]).length) {
    console.error('publicado · ✗ nem a primeira companhia da tabela está nos scripts de out/')
    return 1
  }
  const vazou = deForaNoScript(
    baixados,
    lerDados('fora.json').foraDoConjunto.map((e) => e.cnpj),
  )
  if (vazou.length) {
    console.error(
      `publicado · ✗ ${vazou.length} companhias que não estão na tabela vão no JavaScript, ` +
        `a começar por ${vazou[0]}.\n  Quem importa conteudo/fora.ts é o build, nunca um ` +
        `componente do navegador.`,
    )
    return 1
  }
  console.log('publicado · ✓ nenhuma companhia de fora da tabela vai no JavaScript')
  return 0
}

process.exit(process.argv.includes('--provar') ? provar() : verificar())
