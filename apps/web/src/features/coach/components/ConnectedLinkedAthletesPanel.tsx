'use client'

import { useAthletes } from '@/features/coach/hooks/useAthletes'
import { LinkedAthletesPanel } from './LinkedAthletesPanel'

/**
 * T-001.4 — wires the read-only linked-athletes panel to
 * `coach_athlete_links` via `coachingApi.getAthletes`.
 */
export function ConnectedLinkedAthletesPanel() {
  const { athletes, isLoading, error } = useAthletes()
  return <LinkedAthletesPanel athletes={athletes} isLoading={isLoading} error={error} />
}
