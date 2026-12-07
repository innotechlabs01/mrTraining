'use client';

import { useState } from 'react';
import {
  Search,
  Bell,
  ChevronDown,
  Settings,
  LogOut,
  Menu,
  Calendar,
} from 'lucide-react';

interface FitFlowHeaderProps {
  displayName?: string;
  avatarUrl?: string;
  onOpenCommandPalette: () => void;
  onSignOut: () => void;
  onToggleMobileMenu: () => void;
  dateRange: string;
  onDateRangeChange: (range: string) => void;
}

export function FitFlowHeader({
  displayName = 'Admin',
  avatarUrl,
  onOpenCommandPalette,
  onSignOut,
  onToggleMobileMenu,
  dateRange,
  onDateRangeChange,
}: FitFlowHeaderProps) {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const notifications: { id: string; title: string; desc: string; time: string; unread: boolean }[] = [];

  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-border bg-surface-0/90 px-4 sm:px-8 backdrop-blur-md">
      {/* Mobile hamburger button */}
      <button
        type="button"
        onClick={onToggleMobileMenu}
        aria-label="Abrir navegación"
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-border text-text-secondary hover:text-text-primary lg:hidden"
      >
        <Menu size={20} />
      </button>

      {/* Search Input Bar */}
      <div className="flex-1 max-w-md">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex w-full items-center justify-between rounded-full border border-border bg-surface-1 px-4 py-2.5 text-xs text-text-secondary shadow-inner transition-colors hover:border-surface-6 hover:text-text-primary"
        >
          <div className="flex items-center gap-2.5">
            <Search size={16} className="text-text-secondary" />
            <span>Buscar en el panel...</span>
          </div>
          <kbd className="hidden sm:inline-flex items-center gap-1 rounded bg-surface-3 px-2 py-0.5 text-[10px] font-mono text-text-secondary">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-3 sm:gap-4 ml-4">
        {/* Global Date Filter dropdown */}
        <div className="hidden md:flex items-center gap-1.5 rounded-full border border-border bg-surface-1 px-3 py-1.5 text-xs text-text-primary">
          <Calendar size={13} className="text-brand-primary" />
          <select
            value={dateRange}
            onChange={(e) => onDateRangeChange(e.target.value)}
            className="bg-transparent text-xs font-semibold text-text-primary focus:outline-none cursor-pointer"
          >
            <option value="today" className="bg-surface-1 text-text-primary">Hoy</option>
            <option value="week" className="bg-surface-1 text-text-primary">Últimos 7 días</option>
            <option value="month" className="bg-surface-1 text-text-primary">Este mes</option>
            <option value="year" className="bg-surface-1 text-text-primary">Año 2026</option>
          </select>
        </div>

        {/* Notifications Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen(!notificationsOpen);
              setUserMenuOpen(false);
            }}
            aria-label="Notificaciones"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-1 text-text-secondary hover:border-surface-6 hover:text-text-primary transition-colors"
          >
            <Bell size={18} />
            {notifications.some((n) => n.unread) && (
              <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-brand-primary ring-2 ring-surface-0" />
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 rounded-2xl border border-border bg-surface-1 p-3 text-text-primary shadow-2xl animate-in zoom-in-95 z-50">
              <div className="flex items-center justify-between border-b border-border pb-2 px-2">
                <span className="text-xs font-bold uppercase tracking-wider text-text-primary">
                  Notificaciones
                </span>
                <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] font-bold text-text-secondary">
                  {notifications.filter((n) => n.unread).length} Nuevas
                </span>
              </div>

              {notifications.length === 0 ? (
                <div className="py-6 text-center text-xs text-text-secondary">
                  Sin notificaciones nuevas.
                </div>
              ) : (
                <div className="divide-y divide-border my-1">
                  {notifications.map((n) => (
                    <div key={n.id} className="p-2.5 hover:bg-surface-3 rounded-xl transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-text-primary leading-tight">{n.title}</p>
                        <span className="text-[10px] text-text-secondary shrink-0">{n.time}</span>
                      </div>
                      <p className="text-[11px] text-text-secondary mt-1">{n.desc}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setUserMenuOpen(!userMenuOpen);
              setNotificationsOpen(false);
            }}
            className="flex items-center gap-3 rounded-full border border-transparent p-1 sm:px-2.5 sm:py-1 hover:border-border hover:bg-surface-1 transition-colors"
          >
            {/* User Avatar with fallbacks */}
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-brand-primary/30 bg-brand-primary/15 text-sm font-bold text-brand-primary">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
              ) : (
                <span>{displayName.slice(0, 2).toUpperCase()}</span>
              )}
            </div>

            <div className="hidden sm:block text-left">
              <div className="text-xs font-bold text-text-primary leading-tight">{displayName}</div>
              <div className="text-[10px] font-medium text-text-secondary">Super Admin</div>
            </div>

            <ChevronDown size={14} className="hidden sm:block text-text-secondary" />
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-48 rounded-2xl border border-border bg-surface-1 p-1.5 text-xs text-text-primary shadow-2xl animate-in zoom-in-95 z-50">
              <div className="border-b border-border px-3 py-2 text-[11px] text-text-secondary">
                Conectado como <strong className="text-text-primary">{displayName}</strong>
              </div>
              <a
                href="/admin/settings"
                className="flex items-center gap-2 rounded-xl px-3 py-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary transition-colors"
              >
                <Settings size={14} /> Configuración
              </a>
              <button
                type="button"
                onClick={onSignOut}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-error hover:bg-surface-3 transition-colors"
              >
                <LogOut size={14} /> Cerrar Sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
