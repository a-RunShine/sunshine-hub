import { ActionButton } from '@/components/common/ActionButton'
import { cn } from '@/lib/utils'

interface PaginationNavProps {
  readonly page: number
  readonly totalPages: number
  readonly onPageChange: (page: number) => void
  readonly ariaLabel: string
  readonly className?: string
}

export function PaginationNav({
  page,
  totalPages,
  onPageChange,
  ariaLabel,
  className,
}: PaginationNavProps) {
  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'mt-8 flex items-center justify-center gap-4 border-t border-line pt-6',
        className,
      )}
    >
      <ActionButton
        intent="secondary"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        上一页
      </ActionButton>
      <span className="font-mono text-[13px] tabular-nums text-muted">
        第 {page} / {totalPages} 页
      </span>
      <ActionButton
        intent="secondary"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        下一页
      </ActionButton>
    </nav>
  )
}
