'use client'

import { usePathname } from 'next/navigation'
import { Bell, Menu, LogOut, Clock } from 'lucide-react'
import { useToday } from '../../hooks/useToday'
import { useMessages } from '../../hooks/useMessages'
import { useAuth } from '@clerk/nextjs'
import { useCoachPanel } from './CoachPanelContext'
import { ThemeToggle } from './ThemeToggle'
import { cn } from '@/lib/utils'

const ROUTE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: '/coach/today', title: 'Hoy' },
  { prefix: '/coach/users', title: 'Atletas' },
  { prefix: '/coach/workouts', title: 'Entrenamientos' },
  { prefix: '/coach/training', title: 'Asignar Rutinas' },
  { prefix: '/coach/events', title: 'Eventos' },
  { prefix: '/coach/agendamiento', title: 'Agendamiento' },
  { prefix: '/coach/challenges', title: 'Desafíos' },
  { prefix: '/coach/planes', title: 'Planes' },
  { prefix: '/coach/plan', title: 'Mi Membresía' },
  { prefix: '/coach/ally', title: 'Aliados' },
  { prefix: '/coach/ventas', title: 'Ventas' },
  { prefix: '/coach/earnings', title: 'Ganancias' },
  { prefix: '/coach/blog', title: 'Blog' },
  { prefix: '/coach/live-session', title: 'Sesiones en Vivo' },
  { prefix: '/coach/landing', title: 'Landing Page' },
  { prefix: '/coach/support', title: 'Soporte' },
]

function resolvePageTitle(pathname: string | null): string {
  if (!pathname || pathname === '/coach' || pathname === '/coach/') return 'Panel Coach'
  const match = ROUTE_TITLES.find((item) => pathname.startsWith(item.prefix))
  return match?.title ?? 'Panel Coach'
}

function formatWeekday(): string {
  return new Date().toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

const STATUS_COLORS: Record<string, string> = {
  current: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.5)]',
  upcoming: 'bg-text-secondary/50',
  past: 'bg-text-secondary/25',
}

export function TopBar({ onMenuClick, user, membershipStatus }: { onMenuClick: () => void; user: { name: string; initials: string; membershipStatus?: 'active' | 'omitted' } | null; membershipStatus: 'active' | 'omitted' }) {
  const pathname = usePathname()
  const { currentBlock } = useToday()
  const { unreadCount } = useMessages()
  const { openPanel } = useCoachPanel()
  const { signOut } = useAuth()
  const pageTitle = resolvePageTitle(pathname)

  return (
    <header className="fixed top-0 left-0 lg:left-64 right-0 h-14 bg-surface-1/90 backdrop-blur-xl border-b border-border z-20 flex items-center justify-between px-4 lg:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          className="p-2 rounded-xl text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-all active:scale-95 lg:hidden flex-shrink-0"
          aria-label="Abrir menú de navegación"
        >
          <Menu size={20} />
        </button>
        <h1 className="font-display text-sm font-bold uppercase tracking-wide text-text-primary flex-shrink-0">
          {pageTitle}
        </h1>
        <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-text-secondary whitespace-nowrap truncate shrink-0 capitalize">
          <Clock size={12} className="flex-shrink-0" />
          {formatWeekday()}
        </span>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        {currentBlock && (
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-2 border border-border shrink-0">
            <span className={`w-2 h-2 rounded-full ${STATUS_COLORS[currentBlock.status]}`} />
            <span className="text-xs text-text-secondary font-medium">{currentBlock.label}</span>
            <span className="text-[10px] text-text-secondary tabular-nums">{currentBlock.time}</span>
          </div>
        )}

        <ThemeToggle />

        <button
          type="button"
          className="relative p-2 rounded-xl text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-all active:scale-95"
          onClick={() => openPanel('message', {})}
          aria-label={`Notificaciones${unreadCount > 0 ? `, ${unreadCount} sin leer` : ''}`}
        >
          <Bell size={18} />
          {unreadCount > 0 && (
            <span className="absolute top-0.5 right-0.5 flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none tabular-nums">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 pl-1 border-l border-border">
          <div className="flex items-center gap-1.5">
            <span className={cn(
              'px-2 py-0.5 rounded-full text-xs font-semibold',
              membershipStatus === 'active'
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'bg-amber-500/20 text-amber-400'
            )}>
              {membershipStatus === 'active' ? 'Activa' : 'Omitida'}
            </span>
          </div>
          <div
            className="w-8 h-8 rounded-full bg-brand-primary flex items-center justify-center text-text-inverse text-xs font-bold ring-2 ring-surface-2"
            title={user?.name ?? 'Coach'}
          >
            {user?.initials ?? 'MR'}
          </div>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              window.location.href = '/';
            }}
            className="p-1.5 rounded-lg text-text-secondary hover:text-red-400 hover:bg-red-500/10 transition-all"
            aria-label="Cerrar sesión"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </header>
  )
}
