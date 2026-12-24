/**
 * THE TABLE AS A FILE, for whoever wants the numbers and not the page. It is made in the
 * same build, from the same `companhias` the table draws, so the two cannot be of
 * different days.
 *
 * What each column is, in words, is in `conteudo/dicionario.json`. A column with no entry
 * there, or an entry with no column, stops the build: a file somebody else's program reads
 * is a promise, and a column that changed its name in silence breaks it far from here.
 *
 * With no JSON imported, on purpose: this way `testes/abertos.test.mjs` runs it.
 */
import type { Companhia } from '@/conteudo/dados'
import type { Dicionario } from '@/conteudo/dicionario'
import type { Glossario } from '@/conteudo/glossario'

import { preencher } from './formatos.ts'
import { enderecoDaEntrega, type Registro } from './recibo.ts'

type Valor = string | number | null
export type LinhaAberta = Record<string, Valor>

/** `retornoSobrePatrimonio` → `retorno_sobre_patrimonio`: a name that needs no quotes in SQL. */
const comTraco = (chave: string) => chave.replace(/[A-Z]/g, (letra) => `_${letra.toLowerCase()}`)

/** The filing the numbers of a company came in. */
export function entregaDe({ entregas }: Registro) {
  const { documento, versao, recebidaEm } = entregas[entregas.length - 1]
  return { documento, versao, recebidaEm, link: enderecoDaEntrega(documento) }
}

/**
 * One company, one row. A blank is never alone: next to each ratio is the reason it has no
 * number, and what to know about the one it has.
 *
 * The number that was struck out does not come here. In a column somebody is going to
 * average, it would be one more number; whoever wants it finds it in the JSON, inside the
 * cell that explains it.
 */
export function linhaDe(c: Companhia, registro: Registro, licenca: string): LinhaAberta {
  const { documento, versao, recebidaEm, link } = entregaDe(registro)
  const linha: LinhaAberta = {
    cnpj: c.cnpj,
    nome: c.nome,
    codigos: c.tickers.join(' '),
    codigo_declarado: c.codigoDeclarado || null,
    codigos_encerrados: c.encerrados.map((p) => p.codigo).join(' ') || null,
    encerrados_em: c.encerrados.map((p) => p.em).join(' ') || null,
    mercado_declarado: c.mercado,
    registro_cancelado_em: c.registroCanceladoEm,
    exercicio: c.exercicio,
    base: c.base,
    escala: c.escala,
    receita: c.receita,
    lucro: c.lucro,
    patrimonio: c.patrimonio,
    ativo_total: c.ativoTotal,
  }
  for (const [chave, i] of Object.entries(c.indicadores)) {
    const nome = comTraco(chave)
    linha[nome] = i.valor
    linha[`${nome}_motivo`] = i.motivo ?? null
    linha[`${nome}_nota`] = i.alerta ?? i.ressalva ?? i.correcao ?? null
  }
  const { de, ate } = c.indicadores.crescimentoDeReceita
  return {
    ...linha,
    crescimento_de_receita_desde: de ?? null,
    crescimento_de_receita_ate: ate ?? null,
    documento,
    versao,
    recebido_em: recebidaEm,
    link,
    licenca,
  }
}

/** RFC 4180, in UTF-8: a comma between fields, a dot in the decimals, CRLF between rows. */
export function emCsv(linhas: LinhaAberta[]): string {
  const campo = (valor: Valor) => {
    const texto = valor === null ? '' : String(valor)
    return /[",\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto
  }
  const colunas = Object.keys(linhas[0])
  return [colunas, ...linhas.map((linha) => colunas.map((c) => linha[c]))]
    .map((campos) => campos.map(campo).join(','))
    .join('\r\n')
    .concat('\r\n')
}

type Campo = { nome: string; tipo: string; en: string; pt: string }

/** The entries of the dictionary, the eighteen columns of the ratios included. */
export function camposDe(
  { colunas, porIndicador }: Dicionario,
  { pt, en }: { pt: Glossario; en: Glossario },
): Campo[] {
  const chaves = (listas: { chave: string }[][]) => listas.flatMap((l) => l.map((m) => m.chave))
  const motivos = chaves([pt.semNumero.motivos]).join(', ')
  const notas = chaves([pt.foraDaOrdem.alertas, pt.ressalvas.lista, pt.correcoes]).join(', ')
  const doIndicador = pt.lista.flatMap((i, n) => {
    const campo = (sufixo: string, tipo: string, qual: keyof typeof porIndicador, lista = '') => {
      const { pt: emPortugues, en: emIngles } = porIndicador[qual]
      return {
        nome: comTraco(i.chave) + sufixo,
        tipo,
        en: preencher(emIngles, { nome: en.lista[n].nome, chaves: lista }),
        pt: preencher(emPortugues, { nome: i.nome, chaves: lista }),
      }
    }
    return [
      campo('', 'number', i.unidade as 'porcento' | 'vezes'),
      campo('_motivo', 'string', 'motivo', motivos),
      campo('_nota', 'string', 'nota', notas),
    ]
  })
  return [...colunas, ...doIndicador]
}

/**
 * THE DICTIONARY, in the format other programs already read: a `datapackage.json`, of the
 * Data Package standard, next to the CSV it is about.
 */
export function pacoteDe(
  dicionario: Dicionario,
  campos: Campo[],
  [amostra]: LinhaAberta[],
  { pagina, fonteUrl, versao }: { pagina: string; fonteUrl: string; versao: string },
) {
  const porNome = new Map(campos.map((c) => [c.nome, c]))
  const colunas = Object.keys(amostra)
  const semTexto = colunas.filter((nome) => !porNome.has(nome))
  const semColuna = [...porNome.keys()].filter((nome) => !colunas.includes(nome))
  if (semTexto.length || semColuna.length) {
    throw new Error(
      `conteudo/dicionario.json não bate com o CSV: sem texto, ${semTexto.join(', ') || 'nenhuma'}; ` +
        `sem coluna, ${semColuna.join(', ') || 'nenhuma'}. As colunas são de lib/abertos.ts.`,
    )
  }
  const { licenca, fonte } = dicionario
  return {
    name: dicionario.nome,
    title: dicionario.titulo,
    description: dicionario.descricao,
    homepage: pagina,
    version: versao,
    licenses: [{ name: licenca.nome, title: licenca.titulo, path: licenca.url }],
    sources: [{ title: fonte, path: fonteUrl }],
    resources: [
      {
        name: 'empresas',
        path: 'empresas.csv',
        format: 'csv',
        mediatype: 'text/csv',
        encoding: 'utf-8',
        schema: {
          primaryKey: 'cnpj',
          missingValues: [''],
          fields: colunas.map((nome) => {
            const { tipo, en, pt } = porNome.get(nome)!
            return { name: nome, type: tipo, description: en, descricao: pt }
          }),
        },
      },
    ],
  }
}
