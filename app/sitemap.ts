import type { MetadataRoute } from 'next'

import { CAMINHOS, IDIOMAS, alternativas, site } from '@/conteudo/carregar'
import { procedencia } from '@/conteudo/dados'

/**
 * `force-static` is WHAT MAKES THIS FILE EXIST under `output: "export"`. A
 * metadata route is treated as dynamic by default, and export has no server to
 * answer a dynamic route: without this line `sitemap.xml` is not emitted, the
 * build does not complain, and the absence only shows up in Search Console
 * weeks later. The same holds for `robots.ts` and `manifest.ts`.
 */
export const dynamic = 'force-static'

// WITH THE TRAILING SLASH, because `trailingSlash: true` in `next.config.ts` makes
// `/assay/` the canonical form, and that is what comes out in `<link rel="canonical">`
// and in `og:url`. A sitemap announcing `/assay` while the canonical declares `/assay/`
// is two answers to the same question, and the one who picks which to index stops being
// this repository.
const endereco = (caminho: string) => `${site.meta.urlBase}${caminho}`

export default function sitemap(): MetadataRoute.Sitemap {
  return IDIOMAS.map((idioma) => ({
    url: endereco(CAMINHOS[idioma]),
    // CONTENT date, not `new Date()`. With `new Date()` the same commit
    // generates different bytes on every build, and a build that is not
    // reproducible cannot be compared between two runs. The data is content too, and it
    // changes without anybody touching `site.json`: whichever came last.
    lastModified: [site.meta.atualizadoEm, procedencia.coletadoEm].sort().at(-1),
    changeFrequency: 'monthly',
    priority: 1,
    alternates: { languages: alternativas(endereco) },
  }))
}
