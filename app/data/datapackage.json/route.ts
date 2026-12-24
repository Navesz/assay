import { pacote } from '@/conteudo/abertos'

// See the note in `sitemap.ts`: without `force-static` the export has no such file.
export const dynamic = 'force-static'

export const GET = () => Response.json(pacote)
