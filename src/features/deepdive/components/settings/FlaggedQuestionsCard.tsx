import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { loadBank } from '@/features/deepdive/quiz/load'
import { bankFile, flagExport } from '@/features/deepdive/quiz/flags'
import { dispatchGame, useGame } from '@/features/deepdive/store/game.store'
import { downloadJson, fileStamp } from '@/features/deepdive/utils/download'
import { quizPath } from '@/features/deepdive/utils/links'

type Prompts = Map<string, string>

const key = (topicId: string, questionId: string) => `${topicId}/${questionId}`

/** Question prompts for the flagged topics, loaded from their banks. */
const usePrompts = (topicIds: string[]): Prompts => {
  const [prompts, setPrompts] = useState<Prompts>(new Map())
  const wanted = topicIds.join(',')

  useEffect(() => {
    let cancelled = false
    const ids = wanted ? wanted.split(',') : []
    Promise.all(ids.map((topicId) => loadBank(topicId).catch(() => null))).then((results) => {
      if (cancelled) return
      const next: Prompts = new Map()
      results.forEach((result, index) => {
        if (!result?.ok) return
        result.bank.questions.forEach((question) =>
          next.set(key(ids[index], question.id), question.prompt)
        )
      })
      setPrompts(next)
    })
    return () => {
      cancelled = true
    }
  }, [wanted])

  return prompts
}

/** Questions flagged as wrong or unclear, to fix in the repo (Game_Design §4.3). */
export function FlaggedQuestionsCard() {
  const flags = useGame((game) => game.flags)
  const topicIds = useMemo(() => [...new Set(flags.map((flag) => flag.topicId))].sort(), [flags])
  const prompts = usePrompts(topicIds)
  const entries = useMemo(
    () => flagExport(flags, (topicId, questionId) => prompts.get(key(topicId, questionId))),
    [flags, prompts]
  )

  const exportFlags = () => {
    downloadJson(`deepdive_flags_${fileStamp()}.json`, entries)
    toast.success(`Exported ${entries.length} flagged question${entries.length === 1 ? '' : 's'}`)
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Flagged questions</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Questions you marked as wrong or unclear. Export the list to fix the banks, then remove
            each flag.
          </p>
        </div>
        {entries.length > 0 && (
          <Button variant="outline" size="sm" onClick={exportFlags}>
            <Download /> Export
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            No flagged questions. Use Flag on a quiz result to add one.
          </p>
        ) : (
          <ul className="divide-y">
            {entries.map((entry) => {
              const title = CATALOG.topics[entry.topicId]?.title ?? entry.topicId
              return (
                <li
                  key={key(entry.topicId, entry.questionId)}
                  className="flex items-start gap-3 py-3 text-sm first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium">
                      <Link to={quizPath(entry.topicId, 'practice')} className="hover:underline">
                        {title}
                      </Link>{' '}
                      <span className="font-mono text-xs text-muted-foreground">
                        {entry.questionId}
                      </span>
                    </p>
                    {entry.prompt && <p className="line-clamp-2">{entry.prompt}</p>}
                    {entry.note && <p className="text-muted-foreground">Note: {entry.note}</p>}
                    <p className="font-mono text-xs text-muted-foreground">
                      {bankFile(entry.topicId)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove the flag on ${title} ${entry.questionId}`}
                    onClick={() =>
                      dispatchGame({
                        type: 'QUESTION_UNFLAGGED',
                        topicId: entry.topicId,
                        questionId: entry.questionId,
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
