import { type ReactNode } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from './ui/card'

interface SectionCardProps {
  title?: string
  children: ReactNode
}

export default function SectionCard({ title, children }: SectionCardProps) {
  return (
    <Card>
      {title && (
        <CardHeader>
          <CardTitle className="text-lg">{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  )
}
