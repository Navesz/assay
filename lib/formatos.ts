/**
 * HOW A NUMBER, AN AMOUNT AND A DATE ARE WRITTEN in each language of the site. One
 * place, because the table, the receipt and the provenance line print the same things.
 */
import type { Glossario } from '@/conteudo/glossario'

type Grandezas = Glossario['grandezas']

export function formatosDe(idioma: string, g: Grandezas) {
  const numero = (minimo: number, maximo = minimo, resto: Intl.NumberFormatOptions = {}) => {
    const formato = new Intl.NumberFormat(idioma, {
      minimumFractionDigits: minimo,
      maximumFractionDigits: maximo,
      ...resto,
    })
    return (valor: number) => formato.format(valor)
  }
  const [inteiro, umaCasa, vezes] = [numero(0), numero(1), numero(2)]
  const porcento = numero(1, 1, { style: 'percent' })
  // At noon UTC on both sides: `2025-12-31` read as local time in Brazil is the 30th.
  // The month in words outside Portuguese, because 10/09 is October to half the readers.
  const data = new Intl.DateTimeFormat(idioma, {
    timeZone: 'UTC',
    ...(idioma.startsWith('pt')
      ? { day: '2-digit', month: '2-digit' }
      : { day: 'numeric', month: 'short' }),
    year: 'numeric',
  })

  // Three digits: "465 milhões", "1,37 bilhão". A sentence is no place for the fourth.
  const extenso = new Intl.NumberFormat(idioma, {
    notation: 'compact',
    compactDisplay: 'long',
    maximumSignificantDigits: 3,
  })

  return {
    idioma,
    /** By the `unidade` of the glossary. */
    indicador: (valor: number, unidade: string) =>
      unidade === 'porcento' ? porcento(valor) : vezes(valor),
    /** How many times one amount is another, with the decimals a calculator needs. */
    vezes: numero(4),
    /** The digits of a filing. Vittia files thousands with decimals. */
    entregue: numero(0, 3),
    /**
     * An amount in the unit where it can be read. Everything in billions showed "0,0 bi"
     * in 38 of the 336 rows, from R$ 49 million of revenue to none at all, and those two
     * are not the same company.
     */
    reais(valor: number): string {
      // Compared after the rounding: 999.7 million is "1,0 bi", and not "1.000 mi".
      const aoMenos = (piso: number) => Math.abs(valor) >= piso * 0.9995
      if (aoMenos(1e9)) return `${umaCasa(valor / 1e9)} ${g.bilhoes}`
      if (aoMenos(1e7)) return `${inteiro(valor / 1e6)} ${g.milhoes}`
      if (aoMenos(1e6)) return `${umaCasa(valor / 1e6)} ${g.milhoes}`
      if (aoMenos(1e3)) return `${inteiro(valor / 1e3)} ${g.milhares}`
      return inteiro(valor)
    },
    /** An amount inside a sentence. The plural is the `Intl`'s. */
    porExtenso: (valor: number) => extenso.format(valor),
    data: (iso: string) => data.format(new Date(`${iso}T12:00:00Z`)),
  }
}

export type Formatos = ReturnType<typeof formatosDe>

/** The holes of a sentence of the glossary, `{data}`, filled in. */
export const preencher = (molde: string, partes: Record<string, string | number>) =>
  molde.replace(/\{(\w+)\}/g, (_, nome: string) => String(partes[nome] ?? ''))
