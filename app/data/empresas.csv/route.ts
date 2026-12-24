import { csv } from '@/conteudo/abertos'

// See the note in `sitemap.ts`: without `force-static` the export has no such file.
export const dynamic = 'force-static'

export const GET = () =>
  new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8' } })
