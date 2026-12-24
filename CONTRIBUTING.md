# Working on assay

What this project is, its stack and its commands are in the [README](README.md). The
conventions, and the language each thing is written in, are in [AGENTS.md](AGENTS.md), which is
for people too.

## Start

Node 22.18 or later, because the tests import the `.ts` files directly.

```bash
npm ci
node .githooks/install.mjs   # once per clone
npm run dev
```

The hooks are versioned, and not local config. `pre-commit` looks for secrets in what is
staged; `commit-msg` stops AI co-authorship trailers before the commit exists.

## A wrong number

The most useful thing anybody can send. Open an issue with the link to the receipt and what
the filing says instead. If you are fixing it, the rules are pure functions in
`ferramental/derivar.mjs`, and each one has a test in `testes/derivar.test.mjs` with rows copied
from the filing that caused it. `testes/cvm-amostra.txt` is where those rows are.

Nothing in `conteudo/empresas.json`, `fora.json` or `recibos.json` is edited by hand:

```bash
node ferramental/coletar.mjs             # collects from the CVM and rewrites the three, and the numbers in the README
node ferramental/coletar.mjs --conferir  # compares with the CVM and writes nothing
node ferramental/diferenca.mjs           # old value and new value, company by company
```

## The gate

`npm run verificar` is one command and CI calls only it, on Linux and on Windows, so a step
cannot be turned off in the YAML while the badge stays green:

```
format → lint → typecheck → test → published-paths proof → build → published-paths → browser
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
the focus back, a link with a receipt opens it again, the first screen of a phone has room
for five companies with their numbers, and the English page has no Portuguese but names and filed
labels. [axe](https://github.com/dequelabs/axe-core) looks at both languages, on a phone and on
a desktop, in both readings and with a receipt open. It is the one test dependency, because a
list of accessibility rules is not something to write by hand; it is never sent to the visitor.

## The pictures

The recording and the receipt in the README are photographs of the built page, taken by
`ferramental/vitrine.mjs` in the same Chrome. The card of a shared link, one for each language,
is laid out in `ferramental/cartao.mjs` and photographed the same way, in the fonts and the
colors of the page.

```bash
npm run build
node ferramental/vitrine.mjs             # takes the ones that are behind the data
node ferramental/vitrine.mjs --de-novo   # takes them all: after changing how the page looks
```

A picture with numbers in it goes on saying them after they change. So each file carries, in a
comment, the hash of the rows, the numbers and the words it was taken of, and `npm test` fails
when the data gives another one. It does not see a change of color or of spacing: that is what
`--de-novo` is for.

The recording does not play in real time. The page's clock is moved by hand, 40 ms for each
frame, so a busy machine takes longer and does not stutter. The struck numbers are held for a
second and a half, to be read; on the page the rows go right away. The file is written by
`ferramental/gif.mjs`, with no program to install.

The mark is one file, `public/marca.svg`. The favicon and the header use it as it is, the card
has it inside, and `node ferramental/imagens.mjs` draws the two app icons from it.
