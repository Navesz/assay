// WHAT EACH PICTURE OF THE PAGE SAYS, without the picture.
//
// A picture with numbers in it goes on saying them after they change, and nobody rereads a
// README. The ones here are taken by a browser, so no test can take them again and compare:
// it would need the build, Chrome and a minute. What a test can do is ask what the picture
// was of. `vitrine.mjs` seals each file with the hash of what is in here, and
// `testes/figuras.test.mjs` fails when the data of today gives another one.
//
// THE LIMIT: it is the rows, the numbers and the words. A picture taken before a change of
// color or of spacing has the right seal and the old look, and `--de-novo` is for that.

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { traduzir } from '../conteudo/esquema.ts'
import { formatosDe } from '../lib/formatos.ts'
import { ordenar, quantosRiscados, riscadosDoTopo, valorNaOrdem } from '../lib/tabela.ts'
import { cartaoEmHtml } from './cartao.mjs'

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
export const RETORNO = 'retornoSobrePatrimonio'
/** The ones the page itself looks at to say who fell. No picture shows more rows. */
const TOPO = 10

const ler = (...caminho) => readFileSync(join(RAIZ, ...caminho), 'utf8')
const lerJson = (...caminho) => JSON.parse(ler('conteudo', ...caminho))

/** Everything the pictures are made of, as it is in the repository. */
export function acervo() {
  const site = lerJson('site.json')
  const { empresas, exercicio } = lerJson('empresas.json')
  return {
    empresas,
    exercicio,
    recibos: lerJson('recibos.json').recibos,
    glossarios: { pt: lerJson('indicadores.json'), en: lerJson('en', 'indicadores.json') },
    sites: { pt: site, en: traduzir(site, lerJson('en', 'site.json'), 'en/site') },
    marca: ler('public', 'marca.svg'),
  }
}

/** The README is in English, and so are its pictures. */
const LINGUA = 'en'

/** The switch, in the two orders it goes between, with the number each row shows. */
function daTroca({ empresas, exercicio, glossarios, sites }) {
  const { leitura, lista, semNumero, grandezas, rotulos, ...t } = glossarios[LINGUA]
  const f = formatosDe(sites[LINGUA].meta.idioma, grandezas)
  const emOrdem = (qual) =>
    ordenar(empresas, RETORNO, true, qual)
      .slice(0, TOPO)
      .map((c) => ({
        companhia: c,
        retorno: f.indicador(valorNaOrdem(c, RETORNO, qual), 'porcento'),
      }))
  return {
    ingenua: emOrdem('ingenua'),
    conferida: emOrdem('conferida'),
    riscados: quantosRiscados(empresas),
    companhias: empresas.length,
    // The row of who closes in another month says so, by comparison with this one.
    exercicio,
    textos: [
      ...[leitura, lista.map((i) => i.nome), semNumero.motivos, grandezas, rotulos],
      ...[t.avisos, t.mercados, t.foraDaOrdem.marca, t.ressalvas.marca],
    ],
  }
}

/** The receipt of the first one to fall, which is what the switch makes one ask about. */
function doRecibo({ empresas, recibos, glossarios, sites }) {
  const { recibo, lista, semNumero, grandezas } = glossarios[LINGUA]
  const f = formatosDe(sites[LINGUA].meta.idioma, grandezas)
  const [caida] = riscadosDoTopo(empresas, RETORNO, true, TOPO)
  const companhia = caida ?? ordenar(empresas, RETORNO, true)[0]
  return {
    companhia,
    retorno: f.indicador(valorNaOrdem(companhia, RETORNO, 'ingenua'), 'porcento'),
    registro: recibos[companhia.cnpj],
    textos: [recibo, lista.find((i) => i.chave === RETORNO), semNumero.motivos],
  }
}

/**
 * The pictures, one line for each time the browser is asked for one. `arquivos` can be two:
 * a recording also gives the still of whoever turned movement off.
 */
export function figuras(de = acervo()) {
  const { empresas, glossarios, sites, marca } = de
  const [troca, recibo] = [daTroca(de), doRecibo(de)]
  const doCartao = (idioma) =>
    cartaoEmHtml({ empresas, glossario: glossarios[idioma], site: sites[idioma], marca })
  const doLeiame = (nome) => `docs/assets/assay-${nome}`
  return [
    ...['larga', 'estreita'].map((tela) => {
      const nome = tela === 'estreita' ? 'switch-phone' : 'switch'
      const arquivos = [doLeiame(`${nome}.gif`), doLeiame(`${nome}.png`)]
      return { tipo: 'troca', tela, diz: troca, arquivos }
    }),
    { tipo: 'recibo', tela: 'recibo', diz: recibo, arquivos: [doLeiame('receipt.png')] },
    ...Object.keys(sites).map((idioma) => ({
      tipo: 'cartao',
      tela: 'cartao',
      diz: doCartao(idioma),
      arquivos: [`public${sites[idioma].meta.og.caminho}`],
    })),
  ].map((figura) => ({ ...figura, lacre: lacrar(figura.diz) }))
}

/**
 * The spaces are made equal first: the ones `Intl` puts inside "465 million" have changed
 * between versions of Node, and that is not another number.
 */
export const lacrar = (diz) =>
  `assay:${createHash('sha256').update(JSON.stringify(diz).replace(/\s+/g, ' ')).digest('hex')}`

/** What was sealed in a file, or `null`. It is plain text in a comment, in a GIF and in a PNG. */
export const lacreDe = (bytes) => /assay:[0-9a-f]{64}/.exec(bytes.toString('latin1'))?.[0] ?? null

/** The files of a picture that are missing, or that are of other numbers. */
export const atrasados = ({ arquivos, lacre }) =>
  arquivos.filter((arquivo) => {
    try {
      return lacreDe(readFileSync(join(RAIZ, arquivo))) !== lacre
    } catch {
      return true
    }
  })
