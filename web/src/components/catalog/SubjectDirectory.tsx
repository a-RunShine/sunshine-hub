import { useEffect, useMemo, useState } from 'react'
import type { Subject, SubjectKind } from '@/api/catalog'
import { cn } from '@/lib/utils'

const SUBJECT_KIND_LABEL: Record<SubjectKind, string> = {
  FIREARM: '枪械',
  MELEE: '近战武器',
  CHARACTER: '角色',
}

const SUBJECT_KIND_ORDER: readonly SubjectKind[] = ['FIREARM', 'MELEE', 'CHARACTER']

export interface SubjectCounts {
  readonly perSubject: ReadonlyMap<number, number>
  readonly perKind: ReadonlyMap<SubjectKind, number>
  readonly total: number
}

interface SubjectDirectoryProps {
  readonly subjects: readonly Subject[]
  readonly counts: SubjectCounts
  readonly selectedSubjectId: number | undefined
  readonly onSelectSubject: (subjectId: number | undefined) => void
  readonly open: boolean
}

export function SubjectDirectory({
  subjects,
  counts,
  selectedSubjectId,
  onSelectSubject,
  open,
}: SubjectDirectoryProps) {
  const [railQuery, setRailQuery] = useState('')
  const [expanded, setExpanded] = useState<Record<SubjectKind, boolean>>({
    FIREARM: true,
    MELEE: false,
    CHARACTER: false,
  })

  const selectedKind = useMemo(
    () => subjects.find((subject) => subject.id === selectedSubjectId)?.kind,
    [subjects, selectedSubjectId],
  )

  useEffect(() => {
    if (selectedKind === undefined) return
    setExpanded((prev) => (prev[selectedKind] ? prev : { ...prev, [selectedKind]: true }))
  }, [selectedKind])

  const normalizedQuery = railQuery.trim().toLowerCase()
  const matchingSubjects = subjects.filter(
    (subject) => normalizedQuery === '' || subject.name.toLowerCase().includes(normalizedQuery),
  )
  const visibleKinds = SUBJECT_KIND_ORDER.filter((kind) =>
    matchingSubjects.some((subject) => subject.kind === kind),
  )

  function toggleKind(kind: SubjectKind) {
    setExpanded((prev) => ({ ...prev, [kind]: !prev[kind] }))
  }

  return (
    <aside
      aria-label="游戏主体目录"
      className={cn(
        'border border-line bg-[#111513] p-3.5 lg:sticky lg:top-20 lg:block lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto',
        open ? 'block' : 'hidden',
      )}
    >
      <div className="mb-3 flex items-center justify-between border-b border-line pb-2.5">
        <h2 className="m-0 text-[13px] font-semibold tracking-[0.04em] text-[#c4cac6]">
          游戏主体目录
        </h2>
        {selectedSubjectId !== undefined && (
          <button
            type="button"
            onClick={() => onSelectSubject(undefined)}
            className="text-[12px] text-muted transition-colors hover:text-accent"
          >
            全部主题
          </button>
        )}
      </div>

      <label className="relative mb-3 flex items-center border border-line bg-ink-950 transition-colors focus-within:border-accent">
        <input
          type="search"
          aria-label="过滤目录条目"
          value={railQuery}
          onChange={(event) => setRailQuery(event.target.value)}
          placeholder="过滤枪械 / 刀型 / 角色"
          className="h-[34px] w-full bg-transparent px-2.5 pr-11 text-[13px] text-foreground outline-none placeholder:text-muted"
        />
        {railQuery.length > 0 && (
          <button
            type="button"
            onClick={() => setRailQuery('')}
            className="absolute right-2 text-[12px] text-muted hover:text-accent"
          >
            清空
          </button>
        )}
      </label>

      <button
        type="button"
        aria-pressed={selectedSubjectId === undefined}
        onClick={() => onSelectSubject(undefined)}
        className={cn(
          'mb-2 flex w-full items-center justify-between border-l-2 px-2.5 py-2 text-left text-[13px] transition-colors',
          selectedSubjectId === undefined
            ? 'border-accent bg-accent/[0.08] font-semibold text-accent'
            : 'border-transparent text-foreground hover:bg-ink-800',
        )}
      >
        <span>全部主题</span>
        <span className="font-mono text-[12px] tabular-nums text-muted">{counts.total}</span>
      </button>

      <div className="space-y-2">
        {visibleKinds.map((kind) => {
          const kindSubjects = matchingSubjects.filter((subject) => subject.kind === kind)
          const isExpanded = normalizedQuery !== '' || expanded[kind]
          const kindCount = counts.perKind.get(kind) ?? 0

          return (
            <div key={kind} className="border-t border-line pt-2">
              <button
                type="button"
                aria-expanded={isExpanded}
                aria-label={`${SUBJECT_KIND_LABEL[kind]}（${kindCount} 件）`}
                onClick={() => toggleKind(kind)}
                className="flex w-full items-center justify-between border-l-2 border-transparent px-2.5 py-1.5 text-left text-[13px] font-semibold text-[#c4cac6] transition-colors hover:text-foreground"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden="true" className="text-[12px] text-muted">
                    {isExpanded ? '▾' : '▸'}
                  </span>
                  <span className="truncate">{SUBJECT_KIND_LABEL[kind]}</span>
                </span>
                <span className="font-mono text-[12px] font-normal tabular-nums text-muted">
                  {kindCount}
                </span>
              </button>

              {isExpanded && (
                <div className="mt-1 space-y-0.5 pl-4">
                  {kindSubjects.map((subject) => {
                    const active = selectedSubjectId === subject.id
                    return (
                      <button
                        key={subject.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSelectSubject(active ? undefined : subject.id)}
                        className={cn(
                          'flex w-full items-center justify-between border-l-2 px-2.5 py-1.5 text-left transition-colors',
                          active
                            ? 'border-accent bg-accent/[0.1] text-accent'
                            : 'border-transparent text-[#c4cac6] hover:bg-ink-800 hover:text-foreground',
                        )}
                      >
                        <span className="min-w-0 truncate text-[13px] font-medium">
                          {subject.name}
                        </span>
                        <span className="ml-2 shrink-0 font-mono text-[12px] tabular-nums text-muted">
                          {counts.perSubject.get(subject.id) ?? 0}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
