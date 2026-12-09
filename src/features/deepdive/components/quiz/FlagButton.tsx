import { useState } from 'react'
import { Flag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { dispatchGame, useGame } from '@/features/deepdive/store/game.store'

/** "This question is wrong or unclear" (Game_Design §4.3). Flags are listed in Settings. */
export function FlagButton({ topicId, questionId }: { topicId: string; questionId: string }) {
  const flagged = useGame((game) =>
    game.flags.some((flag) => flag.topicId === topicId && flag.questionId === questionId)
  )
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')

  if (flagged) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Flag className="h-3.5 w-3.5" /> Flagged. It's listed in Settings.
      </span>
    )
  }

  if (!open) {
    return (
      <Button variant="ghost" size="xs" onClick={() => setOpen(true)}>
        <Flag /> Flag
      </Button>
    )
  }

  return (
    <form
      className="flex w-full flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        dispatchGame({
          type: 'QUESTION_FLAGGED',
          topicId,
          questionId,
          ...(note.trim() ? { note: note.trim() } : {}),
        })
      }}
    >
      <Input
        autoFocus
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="What's wrong or unclear? (optional)"
        aria-label="What's wrong or unclear? (optional)"
        className="h-8 min-w-48 flex-1 text-xs"
      />
      <Button type="submit" size="xs">
        Flag question
      </Button>
      <Button type="button" variant="ghost" size="xs" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  )
}
