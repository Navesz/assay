import { Documento, metadadosDe } from '@/components/documento'

export const metadata = metadadosDe('en')

export default function Raiz({ children }: Readonly<{ children: React.ReactNode }>) {
  return <Documento idioma="en">{children}</Documento>
}
