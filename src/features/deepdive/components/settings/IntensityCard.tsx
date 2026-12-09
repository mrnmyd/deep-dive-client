import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { GAME_CONFIG, type Intensity } from '@/features/deepdive/game/config'
import { dispatchGame, useGame } from '@/features/deepdive/store/game.store'

const OPTIONS: Array<{ id: Intensity; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'standard', label: 'Standard' },
  { id: 'intense', label: 'Intense' },
]

const describe = (id: Intensity) => {
  const { reviewCap, learnMinutes, stretch } = GAME_CONFIG.quests.intensity[id]
  return `Up to ${reviewCap} reviews, ${learnMinutes} minutes of new material${stretch ? ', and a stretch quest' : ', no stretch quest'}.`
}

/** Daily quest size (Game_Design §9.3). It changes quest sizes, not rules. */
export function IntensityCard() {
  const intensity = useGame((game) => game.settings.intensity)

  return (
    <Card>
      <CardHeader>
        <CardTitle id="intensity-title">Study intensity</CardTitle>
        <p className="text-sm text-muted-foreground">
          Sets the size of each day's quests. A change applies from the next game day; today's
          quests stay as they are.
        </p>
      </CardHeader>
      <CardContent>
        <RadioGroup
          aria-labelledby="intensity-title"
          value={intensity}
          onValueChange={(value) =>
            dispatchGame({ type: 'SETTINGS_CHANGED', intensity: value as Intensity })
          }
        >
          {OPTIONS.map((option) => (
            <label
              key={option.id}
              className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm has-[[data-state=checked]]:border-primary"
            >
              <RadioGroupItem value={option.id} className="mt-0.5" aria-label={option.label} />
              <span>
                <span className="block font-medium">{option.label}</span>
                <span className="block text-muted-foreground">{describe(option.id)}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
      </CardContent>
    </Card>
  )
}
