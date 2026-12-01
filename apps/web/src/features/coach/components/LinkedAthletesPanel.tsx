'use client'

import { Users, Loader2 } from 'lucide-react'
import type { AthleteBrief } from '@/features/coach/types'

/**
 * T-001.4 — Panel de atletas vinculados (SOLO LECTURA).
 *
 * Lists athletes linked to the coach via `coach_athlete_links`
 * (Go API `GET /api/v1/coaches/me/athletes`, active links only).
 * Read-only: no edit / unlink / membership actions.
 */

interface LinkedAthletesPanelProps {
  athletes: AthleteBrief[]
  isLoading?: boolean
  error?: string | null
}

function getDisplayName(a: AthleteBrief): string {
  const n = (a.name || '').trim()
  if (!n || n.startsWith('user_') || n.includes('@')) {
    const local = (a.email ?? '').split('@')[0]?.trim()
    return local || n || 'Atleta'
  }
  return n
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function LinkedAthletesPanel({ athletes, isLoading = false, error = null }: LinkedAthletesPanelProps) {
  return (
    <section
      aria-labelledby="linked-athletes-title"
      className="rounded-lg border border-white/10 bg-surface-1 p-5"
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Users size={18} className="text-brand-primary" aria-hidden="true" />
          <h2 id="linked-athletes-title" className="text-sm font-semibold text-white">
            Atletas vinculados
          </h2>
        </div>
        <span className="text-xs text-white/40" aria-live="polite">
          {athletes.length} {athletes.length === 1 ? 'atleta' : 'atletas'}
        </span>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-white/40" role="status">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          Cargando atletas vinculados...
        </div>
      ) : error ? (
        <p className="py-6 text-sm text-red-400" role="alert">
          No pudimos cargar los atletas vinculados. {error}
        </p>
      ) : athletes.length === 0 ? (
        <p className="py-6 text-sm text-white/40">
          Aún no tienes atletas vinculados. Comparte tu link de descarga para que se registren.
        </p>
      ) : (
        <ul className="divide-y divide-white/5" aria-label="Atletas vinculados">
          {athletes.map((athlete) => {
            const name = getDisplayName(athlete)
            return (
              <li key={athlete.id} className="flex items-center gap-3 py-3">
                <div
                  className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-primary/30 to-brand-primary/10 flex items-center justify-center text-xs font-bold text-brand-primary shrink-0"
                  aria-hidden="true"
                >
                  {initials(name)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{name}</p>
                  <p className="text-xs text-white/40 truncate">
                    {[athlete.email, athlete.sport].filter(Boolean).join(' · ') || '—'}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
