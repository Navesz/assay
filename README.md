# assay

![assay — B3 fundamentals with provenance](docs/assets/assay-banner.svg)

> **Fundamentals of Brazil's listed companies, with the source and the date on every number —
> and, next to every indicator, the case where reading it naively leads to the wrong
> conclusion.** No price. No recommendation.

[![verificar](https://github.com/Navesz/assay/actions/workflows/verificar.yml/badge.svg)](https://github.com/Navesz/assay/actions/workflows/verificar.yml)
[![License](https://img.shields.io/badge/code-Apache--2.0-blue)](LICENSE)
[![Data](https://img.shields.io/badge/data-ODbL--1.0-blue)](#where-the-numbers-come-from)
[![Companies](https://img.shields.io/badge/companies-336-6fd3b8)](#whats-in-the-table)
[![Indicators](https://img.shields.io/badge/indicators-6-6fd3b8)](#whats-in-the-table)

[Open the site](https://navesz.github.io/assay/en/) ·
[Em português](https://navesz.github.io/assay/) ·
[Data source](https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/DFP/DADOS/) ·
[Built and gated by rebar](https://github.com/Navesz/rebar)

![the first rows of the published table, ordered by revenue](docs/assets/assay-sample.svg)

Those are the published numbers, generated from `conteudo/empresas.json` by
`ferramental/imagens.mjs` — not a screenshot, and not an example typed by hand. The same
artifact renders the page.

```bash
npm run dev                          # the site
node ferramental/coletar.mjs         # re-collect from the CVM; rewrites the dataset, the receipts and the counts here
node ferramental/imagens.mjs         # redraws the sample above with the new numbers
node ferramental/diferenca.mjs       # what the last collection changed, company by company
npm run verificar                    # the whole gate: lint, types, tests, build, published paths, browser
```

---

## Why this exists

Every site that publishes fundamentals shows you a number. Almost none show you where the
number breaks.

Return on equity looks best exactly when equity is smallest — so a company that borrowed
its way to a thin equity base outranks one that did not. Current ratio counts inventory that
is not moving. Revenue growth counts an acquisition as if it were demand. None of that is a
secret; it is just never printed next to the number, and the number is what people act on.

So this site prints it. Every indicator carries three lines, and two of them are the ones
nobody writes:

| | |
|---|---|
| **what it measures** | the ordinary definition |
| **where it misleads** | the concrete case where the naive reading is wrong |
| **what it does not say** | the question this number is not an answer to |

The schema in `conteudo/glossario.ts` makes both of the last two **mandatory**. An
indicator without them does not compile — the build dies, not the page. If no limit can be
written for a number, the number was not understood well enough to publish.

## Naive, or assayed

The table has a switch.

**Naive** is the plain formula over the filed lines, with nothing checked. Rank it by return
on equity and first place goes to a company that lost money and owes more than it owns: a
loss divided by negative equity comes out positive, and the smaller the equity, the better
it looks.

**Assayed** is how the page opens. The same sums, over the same lines, and
<!-- n:riscados -->82<!-- /n --> of the numbers do not hold. They are struck out where they
stand, each with its reason, and then the ranking is done again without them.

| struck out | because |
|---|---|
| return on equity and leverage, with equity below zero | the sign turns a loss into a return, and a debt into none |
| both margins, with revenue below zero | the same: a loss over a negative number comes out positive |
| the operating margin of an insurer | that code holds another account in its chart |
| an amount, or a growth rate, in the wrong scale | the company filed thousands and declared units |
| a growth rate across two measures | the account changed its meaning halfway |

In the last two the right number is known, and it stands next to the one struck out. Every
one of them opens a receipt that does the wrong sum again, from the filed digits.

Two marks go on numbers that are right. A `†` is a margin above 100%: it stays on screen and
leaves the ranking. A `*` stays in the ranking and says on its receipt what to look at: a
profit above the operating result, or a return above 20% in a company that owes more than
five times its equity.

The naive table is not this site's claim, and a picture of it says so: the notice is in the
frame and on every row. No link opens it, and a reload is back to the assayed one. The
headline is written by the data, and on the day the data stops supporting it the page opens
with another.

## A receipt for every number

Click a number, or walk to it with the arrow keys and press Enter, and it prints a receipt:

- **the arithmetic**, with the amounts as they were filed, digit by digit;
- **the lines of the statement** they came from, by account code and by the label the company
  used;
- **the filing**: its number at the CVM, the version, the day it was received and the link to
  download it;
- **where that indicator misleads**.

A cell with no number has one too, and it is the most useful kind. The table refuses the
return on equity of a company that owes more than it owns; the receipt shows the loss, the
negative equity, and the percentage the sum would have given, struck out.

The receipt is the address. This one opens the return on equity of Petrobras, in English and
[in Portuguese](https://navesz.github.io/assay/#PETR4/retornoSobrePatrimonio):

```
https://navesz.github.io/assay/en/#PETR4/retornoSobrePatrimonio
```

The page does the sum again, from the filed digits in `conteudo/recibos.json`, and does not
copy the answer from the dataset. A test compares the two for every cell of the table.

## Where the numbers come from

Every figure is derived from the annual financial statements (DFP) each company filed with
the **CVM**, Brazil's securities regulator, and published as open data. Nothing is scraped
from a broker, and nothing is typed in by hand.

`ferramental/coletar.mjs` downloads the CVM's files, and `ferramental/derivar.mjs` turns
their rows into `conteudo/empresas.json`, the table, `conteudo/recibos.json`, the filed
lines behind it, and `conteudo/fora.json`, who was left out. Between the two is the
difference between right and plausible. Each line below is a wrong number that got past an earlier version of this
collector, or was about to. Each one now has a test, with rows copied from the filing that
caused it:

- **Which year.** Every filing carries the current year *and* the one before, in the same
  file. The filter is `DT_FIM_EXERC === DT_REFER`, which does not depend on the string
  `ÚLTIMO` surviving the file's encoding. A company can also refile: only the highest
  `VERSAO` is read.
- **Which statement.** The consolidated one, when there is one. TIM files it full of zeros and
  Assaí files none, and both have the real numbers in the individual statement. That one is
  then used for the whole series, and the row says so.
- **Which account.** An account is its label, not its code. In a bank, `2.03` is not equity, so
  banks are left out. In an insurer, `3.05` is not the operating result, so that one cell is
  blank. A label the collector has never seen stops it.
- **Which scale.** Amounts come in units or in thousands, as the company declares. Padtec went
  on filing thousands and declared units, which shrank it a thousand times. Every year is on
  file twice, in its own filing and as the comparison column of the next one, and that is how
  the wrong declaration shows up.
- **Which fiscal year.** Raízen closes in March. Each company is shown by its newest statement,
  and the row gives the date when it is not the one most companies share.
- **Which code.** It is typed by the company in its registration form. CSN typed `4030`. The
  table shows what was typed instead of a code from somewhere else, and gives the date when
  the form says that trading ended.
- **No number where the formula breaks.** A loss divided by negative equity comes out as a
  positive return, and it used to put the worst losses at the top of the ranking. With equity
  at or below zero there is no return and no leverage; with revenue at or below zero there is
  no margin. The cell says why. A margin above 100% is shown, marked, and left out of the
  sorting.

| | |
|---|---|
| source | Comissão de Valores Mobiliários — `dados.cvm.gov.br` |
| statement | DFP, fiscal year ending <!-- n:exercicio -->2025-12-31<!-- /n --> unless the row says otherwise |
| companies that filed | <!-- n:entregues -->675<!-- /n --> |
| companies in the table | **<!-- n:publicadas -->336<!-- /n -->**, <!-- n:individuais -->44<!-- /n --> of them by the individual statement |
| left out | <!-- n:fora -->339<!-- /n -->, each one named on the page with the reason |
| — no share on the exchange, by its own form | <!-- n:sem-acao-em-bolsa -->304<!-- /n --> |
| — a bank's chart of accounts | <!-- n:plano-de-banco -->19<!-- /n --> |
| — no registration form this year | <!-- n:sem-ficha-cadastral -->11<!-- /n --> |
| — stopped trading before the fiscal year | <!-- n:negociacao-encerrada -->5<!-- /n --> |
| — statement filed with nothing but zeros | <!-- n:demonstracao-zerada -->0<!-- /n --> |
| data licence | **ODbL-1.0**, share-alike |

The counts in this file are written by the collector, and a test fails when they are not the
ones in the data.

### Checked every Monday

[![atualizar](https://github.com/Navesz/assay/actions/workflows/atualizar.yml/badge.svg)](https://github.com/Navesz/assay/actions/workflows/atualizar.yml)

`.github/workflows/atualizar.yml` runs the collector once a week. When the CVM has nothing
new it writes nothing, and the run is the record that somebody looked. When it does, it opens
a pull request that lists, by name, who came in, who left, who changed its name, and every
number that changed for the same fiscal year, with the old value and the new one. A person
accepts it or not. The date on the page is the one of the last change.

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
covers. <!-- n:com-crescimento -->313<!-- /n --> of the companies in the table have one.

Every column sorts in both directions, with the mouse, a finger or the keyboard. **A missing value always sorts last**, in both directions —
treating absence as zero would put the companies with no data at the top of "smallest first",
as if they were the best, which is the worst possible outcome for a table that promises to
say where each number came from.

## What it deliberately does not have

**No price.** No P/E, no P/B, no dividend yield, no market cap. Price is not in the CVM's
open data, and pulling it from a broker's API would mean a number with a different source,
a different timestamp and a different licence sitting in the same row as the audited ones —
with nothing on screen saying so. The site would stop being able to keep its one promise.

**No recommendation.** No suggested portfolio, no score, no buy ranking, no per-ticker
analysis. This is a reading tool, not advice.

## The stack

| piece | choice | why |
|---|---|---|
| framework | Next 16, App Router, `output: "export"` | publishes to GitHub Pages with no server |
| rendering | fully static | `og:image` has to exist for scrapers that run no JavaScript |
| UI | shadcn, `base-nova` style, over `@base-ui/react` | no Radix |
| styling | Tailwind 4 | comes with the preset |
| content | `conteudo/*.json` in Portuguese, `conteudo/en/*.json` in English, validated at build time | one contract for both: a text missing in one language kills the build, not the page |
| data | `conteudo/empresas.json`, `conteudo/fora.json` and `conteudo/recibos.json`, derived from the CVM | regenerable from the source; the receipts are only downloaded when somebody heads for a number, and who was left out never is |
| receipt | the browser's own `<dialog>` | keeps the focus, closes with Esc, and is not a dependency |
| brand | `public/marca.svg` | one file; the favicon, the header, the og card and both app icons are all derived from it |

Zero hand-drawn assets: `node ferramental/imagens.mjs` reads `public/marca.svg` and
`app/globals.css` and regenerates the og card, the two manifest icons, the banner above and
the table sample. Change the mark, run it once, and all five follow.

## The gate

`npm run verificar` is one command and CI calls only it, so a step cannot be turned off in
the YAML while the badge stays green:

```
lint → typecheck → test → published-paths proof → build → published-paths → browser
```

The last two look at what was built, and not at what was written.

**Published paths.** This site lives in a **folder**
(`navesz.github.io/assay`), and Next does not carry the `basePath` everywhere: with
`images.unoptimized`, `next/image` writes the `src` raw, and `app/manifest.ts` emitted
`"start_url": "/"` pointing at the root of the domain. Neither is a type, lint or build
error — they are 404s on the published site with everything green. So `testes/publicado.mjs`
reads the built `out/` and fails any absolute path that does not start with the site's
folder, with one document that fails and one that passes for each format. It also fails if a
company that is not in the table is in the JavaScript, or if the sitemap is older than the
data. A site at the root of a domain reports `n/a` and leaves the denominator instead of
collecting a free pass.

**The browser.** `testes/navegador.mjs` opens `out/` in the Chrome that is already on the
machine, headless, and uses it: the switch goes to the naive ranking and back with the
mouse, a finger and the keyboard, Tab and Enter sort every column and open a receipt, Esc gives
the focus back, a link with a receipt opens it again, the first screen of a phone has five
companies with their numbers, and the English page has no Portuguese but names and filed
labels. [axe](https://github.com/dequelabs/axe-core) looks at both languages, on a phone and on
a desktop, in both readings and with a receipt open. It is the one test dependency, because a list of
accessibility rules is not something to write by hand; it is never sent to the visitor.

Hooks are versioned, not local config:

```bash
node .githooks/install.mjs
```

`pre-commit` scans staged content for secrets; `commit-msg` blocks AI co-authorship trailers
before the commit exists.

## Licence

**Code:** Apache-2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

**Data:** the figures derive from CVM open data under **ODbL-1.0**, which is share-alike:
a derived database must be distributed under the same licence. The files in `conteudo/` and
the ones in `/data/` carry the licence inside them, the CSV on every row, and the page prints
it under the table.

Copyright 2026 Naves.
