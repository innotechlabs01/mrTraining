import { ConnectedLinkedAthletesPanel } from '@/features/coach/components/ConnectedLinkedAthletesPanel'

export const dynamic = 'force-dynamic'

/**
 * T-001.4 — Panel de atletas vinculados (solo lectura).
 * `coach_athlete_links` read-only via Go API. No mutations.
 */
export default function AtletasVinculadosPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-display font-bold text-white">Atletas vinculados</h1>
        <p className="text-sm text-white/40 mt-1">
          Atletas vinculados a tu cuenta. Vista de solo lectura.
        </p>
      </div>
      <ConnectedLinkedAthletesPanel />
    </div>
  )
}
