import { Documento, metadadosDe } from '@/components/documento'

export const metadata = metadadosDe('pt')

export default function Raiz({ children }: Readonly<{ children: React.ReactNode }>) {
  return <Documento idioma="pt">{children}</Documento>
}
