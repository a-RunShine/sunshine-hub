import { ActionLink } from '@/components/common/ActionButton'

interface ContentNotFoundProps {
  readonly title: string
  readonly message: string
  readonly backTo: string
  readonly backLabel: string
}

export function ContentNotFound({ title, message, backTo, backLabel }: ContentNotFoundProps) {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <h1 className="text-[22px] font-semibold text-foreground">{title}</h1>
      <p className="text-[13px] text-muted">{message}</p>
      <ActionLink to={backTo} intent="link">
        {backLabel}
      </ActionLink>
    </div>
  )
}
