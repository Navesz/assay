# assay

**<!-- n:manchete -->Rank 334 companies from Brazil's stock exchange by return on equity, and the winner lost R$ 465 million.<!-- /n -->** <!-- n:explicacao -->By the formula, B100 S.A. returned 62,343.8%: a loss divided by negative equity comes out positive. Here that is struck out, and every number opens its receipt.<!-- /n -->

**[Open the table](https://navesz.github.io/assay/en/)** ·
[Take the data](#take-the-data) ·
[Em português](#em-português)

<a href="https://navesz.github.io/assay/en/">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (max-width: 640px)" srcset="docs/assets/assay-switch-phone.png">
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/assay-switch.png">
    <source media="(max-width: 640px)" srcset="docs/assets/assay-switch-phone.gif">
    <img src="docs/assets/assay-switch.gif" alt="The table ranked by return on equity. By the plain formula, companies that lost money and owe more than they have would be in the top 10. In the Assayed reading their numbers are struck out and listed above the table, and the ranking is of the others.">
  </picture>
</a>

[![verificar](https://github.com/Navesz/assay/actions/workflows/verificar.yml/badge.svg)](https://github.com/Navesz/assay/actions/workflows/verificar.yml)
[![Companies](https://img.shields.io/badge/companies-334-6fd3b8)](#whats-in-the-table)
[![Code](https://img.shields.io/badge/code-Apache--2.0-blue)](LICENSE)
[![Data](https://img.shields.io/badge/data-ODbL--1.0-blue)](#where-the-numbers-come-from)

Return on equity is the profit of the year divided by what the company would have left for its
owners after paying everything it owes. When it owes more than it has, that is a number below
zero, and a loss divided by it comes out positive.

assay does the plain sum, and then checks it. It covers
six ratios for <!-- n:publicadas -->334<!-- /n --> companies from Brazil's stock exchange,
worked out from the statements they filed with the securities regulator. There is no price in
it and no advice.

## What gets struck out

The table has a switch. **Naive** is the plain formula over the filed lines, with nothing
checked. **Assayed** is how the page opens: the same sums, over the same lines, with
the <!-- n:riscados -->82<!-- /n --> numbers that do not hold struck out where they stand, each
with its reason. Then the ranking is done again without them.

| struck out | because |
|---|---|
| return on equity and leverage, with equity below zero | the sign turns a loss into a return, and a debt into none |
| both margins, with revenue below zero | the same: a loss over a negative number comes out positive |
| a growth rate between two revenues below zero | a bigger loss would read as growth |
| the operating margin of an insurer | that code holds another account in its chart |
| an amount, or a growth rate, in the wrong scale | the company filed thousands and declared units |
| a growth rate across two measures | the account changed its meaning halfway |

In the last two the right number is known, and it stands next to the one struck out.

Two marks go on numbers that are right. A `†` is a margin above 100%: it stays on screen and
leaves the ranking. A `*` stays in the ranking and says on its receipt what to look at. It is
on the net margin and on the return on equity when the profit is above the operating result,
and on a return above 20% in a company that owes more than five times its equity.

The naive table is not this site's claim, and a picture of it says so: the notice is in the
frame and on every row. No link opens it, and a reload is back to the assayed one.

## A receipt for every number

<img align="right" width="380" src="docs/assets/assay-receipt.png" alt="A receipt on pale paper: the company, the two filed amounts and their account codes, the result struck out, the reason, where the ratio misleads, and the filing at the CVM with its download.">

Click a number, or walk to it with the arrow keys and press Enter, and it prints a receipt:

- **the sum**, with the amounts as they were filed, digit by digit;
- **the lines of the statement** they came from, by account code and by the label the company
  used;
- **where that ratio misleads**;
- **the filing**: its number at the CVM, the version, the day it was received and the link to
  download it.

A cell with no number has one too. When the table refused a result, the receipt does that sum
from the filed digits, strikes out what it gives, and says why.

Where a ratio misleads is not optional. The schema in `conteudo/glossario.ts` asks for it, and
for what the ratio does not say, and the build stops for an indicator that comes without them.

The receipt is the address. This one opens the return on equity of Petrobras, in English and
[in Portuguese](https://navesz.github.io/assay/#PETR4/retornoSobrePatrimonio):

<https://navesz.github.io/assay/en/#PETR4/retornoSobrePatrimonio>

The page does the sum again, from the filed digits in `conteudo/recibos.json`, and does not
copy the answer from the dataset. A test compares the two for every cell of the table.

Found one that does not match its filing? [Open an issue](https://github.com/Navesz/assay/issues/new)
with the link to the receipt.

<br clear="right">

## Take the data

The table is also three files, made in the same build as the page:

- [`empresas.csv`](https://navesz.github.io/assay/data/empresas.csv): one row per company.
- [`empresas.json`](https://navesz.github.io/assay/data/empresas.json): everything the page
  shows, with the numbers struck out and who was left out.
- [`datapackage.json`](https://navesz.github.io/assay/data/datapackage.json): what each
  column is, in English and in Portuguese.

**pandas**

```python
import pandas as pd
pd.read_csv("https://navesz.github.io/assay/data/empresas.csv")
```

**DuckDB**

```sql
FROM 'https://navesz.github.io/assay/data/empresas.csv';
```

**Excel**: Data › Get Data › Blank Query, and in the formula bar

```
= Table.PromoteHeaders(Csv.Document(Web.Contents("https://navesz.github.io/assay/data/empresas.csv"), [Encoding=65001]))
```

| columns | |
|---|---|
| `cnpj` `nome` `codigos` | who it is, by its tax number, its name and its trading codes |
| `codigo_declarado` `codigos_encerrados` `encerrados_em` `mercado_declarado` `registro_cancelado_em` | why there is no code, and what else its registration says: what was typed instead of one, the codes that stopped trading and when, a market that is not the exchange, a registration the CVM cancelled |
| `exercicio` `base` `escala` | the last day of the fiscal year, which statement, and whether the declared scale held |
| `receita` `lucro` `patrimonio` `ativo_total` | revenue, profit, equity and total assets, in reais |
| `margem_liquida` `margem_operacional` `retorno_sobre_patrimonio` `liquidez_corrente` `alavancagem` `crescimento_de_receita` | the six ratios. A percentage is a fraction: 0.22 is 22% |
| `margem_liquida_motivo`, and one for each ratio | why there is no number. A blank is never alone |
| `margem_liquida_nota`, and one for each ratio | what to know before using the number |
| `crescimento_de_receita_desde` `crescimento_de_receita_ate` | the two ends of the growth rate |
| `documento` `versao` `recebido_em` `link` | the filing at the CVM |
| `licenca` | ODbL-1.0 and the source, on every row |

A number that was struck out is not in the CSV, because nobody reads a note before taking an
average. It is in the JSON, inside the cell that explains it. The `esquema` field there is
the version of the shape: it goes up when a field changes its name or its meaning, or goes
away.

## What's in the table

Six indicators, each computed from the filed statements and each carrying its own limits:

| indicator | from | account |
|---|---|---|
| net margin | net profit ÷ revenue | `3.11` ÷ `3.01` |
| operating margin | operating result ÷ revenue | `3.05` ÷ `3.01` |
| return on equity | net profit ÷ equity | `3.11` ÷ `2.03` |
| current ratio | current assets ÷ current liabilities | `1.01` ÷ `2.01` |
| leverage | total liabilities ÷ equity | (`2.01` + `2.02`) ÷ `2.03` |
| revenue growth | compound annual rate over the last five fiscal years | `3.01` per year |

In an insurer, the net profit is at `3.13`: its `3.11` covers only the continuing operations.

Revenue growth is a **CAGR**, not one year against the last: `(last / first) ^ (1 / years) - 1`
over the last five filings. It is only produced when both ends are positive, because from zero
or from a negative number there is no rate. When the series is shorter, or when the meaning of
the account changed halfway (as it did for insurers in 2023), the cell shows the years it
covers. <!-- n:com-crescimento -->312<!-- /n --> of the companies in the table have one.

Every column sorts in both directions, with the mouse, a finger or the keyboard. **A missing value always sorts last**, in both directions —
treating absence as zero would put the companies with no data at the top of "smallest first",
as if they were the best, which is the worst possible outcome for a table that promises to
say where each number came from.

## Where the numbers come from

Every figure is derived from the annual financial statements (the DFP, the closest thing
Brazil has to a 10-K) that each company filed with the **CVM**, the country's securities
regulator, and that the CVM publishes as open data. Nothing is scraped from a broker, and
nothing is typed in by hand.

`ferramental/coletar.mjs` downloads the CVM's files, and `ferramental/derivar.mjs` turns
their rows into `conteudo/empresas.json`, the table, `conteudo/recibos.json`, the filed
lines behind it, and `conteudo/fora.json`, who was left out. Each line below is a wrong
number that got past an earlier version of this collector, or was about to. Each one now has
a test, with rows copied from the filing that caused it:

- **Which year.** Every filing carries the current year *and* the one before, in the same
  file. The filter is `DT_FIM_EXERC === DT_REFER`, which does not depend on the string
  `ÚLTIMO` surviving the file's encoding. A company can also refile: only the highest
  `VERSAO` is read.
- **Which statement.** The consolidated one, when there is one. TIM files it full of zeros and
  Assaí files none, and both have the real numbers in the individual statement. That one is
  then used for the whole series, and the row says so. When only one year came in the kind of
  statement a row uses, there is no growth rate, because it would compare a group with a
  single company.
- **Which account.** An account is its label, not its code. In a bank, `2.03` is not equity, so
  banks are left out. In an insurer, `3.05` is not the operating result, so that one cell is
  blank. A label the collector has never seen stops it.
- **Which scale.** Amounts come in units or in thousands, as the company declares. Padtec went
  on filing thousands and declared units, which shrank it a thousand times. Every year is on
  file twice, in its own filing and as the comparison column of the next one, and that is how
  the wrong declaration shows up.
- **Which fiscal year.** Raízen closes in March. Each company is shown by its newest statement,
  and the row gives the date when it is not the one most companies share. One that has not
  filed this year's yet stays by the year before, and the row says that too: in December 2026
  Ambipar had filed 2024 and not 2025.
- **Who is in it.** The companies with a share on the exchange, by what they declare in their
  registration form: the market, or a listing segment that only exists there. A share over the
  counter does not count, whatever its code looks like: MRS and Rumo Malha Norte are from the
  same market, and both are left out.
- **Which code.** It is typed by the company in the same form. CSN typed `4030`. The table shows
  what was typed instead of a code from somewhere else, and gives the date when the form says
  that trading ended.
- **No number where the formula breaks.** A loss divided by negative equity comes out as a
  positive return, and it used to put the worst losses at the top of the ranking. With equity
  at or below zero there is no return and no leverage; with revenue at or below zero there is
  no margin. The cell says why. A margin above 100% is shown, marked, and left out of the
  sorting.

| | |
|---|---|
| source | Comissão de Valores Mobiliários — `dados.cvm.gov.br` |
| statement | DFP, fiscal year ending <!-- n:exercicio -->2025-12-31<!-- /n --> unless the row says otherwise |
| companies that filed | <!-- n:entregues -->687<!-- /n -->, <!-- n:atrasadas -->12<!-- /n --> of them only up to the year before |
| companies in the table | **<!-- n:publicadas -->334<!-- /n -->**, <!-- n:individuais -->44<!-- /n --> of them by the individual statement |
| — no share trading today, by their own form | <!-- n:sem-negociar -->6<!-- /n --> |
| — registration cancelled by the CVM since | <!-- n:com-registro-cancelado -->7<!-- /n --> |
| left out | <!-- n:fora -->353<!-- /n -->, each one named on the page with the reason |
| — no share on the exchange, by its own form | <!-- n:sem-acao-em-bolsa -->293<!-- /n --> |
| — shares over the counter, and none on the exchange | <!-- n:so-no-balcao -->19<!-- /n --> |
| — a bank's chart of accounts | <!-- n:plano-de-banco -->20<!-- /n --> |
| — no registration form this year | <!-- n:sem-ficha-cadastral -->16<!-- /n --> |
| — stopped trading before the fiscal year | <!-- n:negociacao-encerrada -->5<!-- /n --> |
| — statement filed with nothing but zeros | <!-- n:demonstracao-zerada -->0<!-- /n --> |
| data licence | **ODbL-1.0**, share-alike |

Every company in the table had a share on the exchange in the fiscal year it is shown by, or
has had one since. Some have left, and the row gives the date.

The counts in this file are written by the collector, and a test fails when they are not the
ones in the data.

### Checked every Monday

[![atualizar](https://github.com/Navesz/assay/actions/workflows/atualizar.yml/badge.svg)](https://github.com/Navesz/assay/actions/workflows/atualizar.yml)

`.github/workflows/atualizar.yml` runs the collector once a week. When the CVM has nothing
new it writes nothing, and the run is the record that somebody looked. When it does, it opens
a pull request that lists, by name, who came in, who left, who changed its name, and every
number that changed for the same fiscal year, with the old value and the new one. A person
accepts it or not. The date on the page is the one of the last change.

The tests do not have last week's numbers written in them, so a proposal that only brings new
filings passes the gate. It fails, and says where, when the data stops agreeing with a sentence
of this file, like the ones above about CSN or Raízen, or brings something the collector has
never seen.

## What it deliberately does not have

**No price.** No P/E, no P/B, no dividend yield, no market cap. Price is not in the CVM's
open data, and pulling it from a broker's API would mean a number with a different source,
a different timestamp and a different licence sitting in the same row as the audited ones —
with nothing on screen saying so. The site would stop being able to keep its one promise.

**No recommendation.** No suggested portfolio, no score, no buy ranking, no per-ticker
analysis. This is a reading tool, not advice.

## Run it

Node 22.18 or later. The last check of the gate, and the pictures, use the Chrome that is on
the machine.

```bash
npm ci
npm run dev                          # the site, at localhost:3000/assay/en/
npm run verificar                    # the whole gate, the same one CI runs
node ferramental/coletar.mjs         # collects from the CVM again: the data, the receipts and the numbers in this file
node ferramental/diferenca.mjs       # what that collection changed, company by company
node ferramental/vitrine.mjs         # takes again the pictures above that are behind the data
```

What the gate checks, and how the pictures are made, is in [CONTRIBUTING.md](CONTRIBUTING.md).

## The stack

| piece | choice | why |
|---|---|---|
| framework | Next 16, App Router, `output: "export"` | publishes to GitHub Pages with no server |
| rendering | fully static | `og:image` has to exist for scrapers that run no JavaScript |
| UI | plain HTML elements: a table, links, radio buttons, `<details>` | the browser already does the focus, the keyboard and the names a screen reader says. A component that needs more has a base declared for it, shadcn in the `base-nova` style over `@base-ui/react`; the page uses none today |
| styling | Tailwind 4 and one stylesheet | the table and the receipt are drawn in `app/globals.css` |
| content | `conteudo/*.json` in Portuguese, `conteudo/en/*.json` in English, validated at build time | one contract for both: a text missing in one language kills the build, not the page |
| data | `conteudo/empresas.json`, `conteudo/fora.json` and `conteudo/recibos.json`, derived from the CVM | regenerable from the source; the receipts are only downloaded when somebody heads for a number, and who was left out never is |
| receipt | the browser's own `<dialog>` | keeps the focus, closes with Esc, and is not a dependency |
| brand | `public/marca.svg` | one file; the favicon, the header, both app icons and the card of a shared link are made from it |

## Em português

O assay calcula seis indicadores de <!-- n:publicadas -->334<!-- /n --> companhias da bolsa
brasileira, a partir das demonstrações que elas entregaram à CVM. Todo número abre um recibo,
com a conta refeita, as linhas entregues e o documento para baixar. Quando a conta não se
sustenta, o número aparece riscado, com o motivo, e a ordem é refeita sem ele. A chave Ingênua
/ Conferida mostra a tabela antes e depois dessa conferência.

Não tem preço, não tem nota e não recomenda nada.

**[Abrir a tabela](https://navesz.github.io/assay/)** ·
[baixar em CSV](https://navesz.github.io/assay/data/empresas.csv)

## Licence

**Code:** Apache-2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

**Data:** the figures derive from CVM open data under **ODbL-1.0**, which is share-alike:
a derived database must be distributed under the same licence. The files in `conteudo/` and
the ones in `/data/` carry the licence inside them, the CSV on every row, and the page prints
it under the table.

Copyright 2026 Naves.
