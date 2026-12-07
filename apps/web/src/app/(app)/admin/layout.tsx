'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import {
  X,
  LogOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { FitFlowSidebar, FITFLOW_NAV_ITEMS } from '@/components/admin/FitFlowSidebar';
import { FitFlowHeader } from '@/components/admin/FitFlowHeader';
import { CommandPalette } from '@/components/admin/CommandPalette';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-0';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser();
  const { signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [dateRange, setDateRange] = useState('month');

  // Load sidebar preference from localStorage
  useEffect(() => {
    try {
      const saved =
        localStorage.getItem('mr_admin_sidebar_collapsed') ??
        localStorage.getItem('fitflow_admin_sidebar_collapsed');
      if (saved !== null) {
        setSidebarCollapsed(saved === 'true');
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('mr_admin_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const superAdminIds = (process.env.NEXT_PUBLIC_SUPER_ADMIN_CLERK_IDS || '')
    .split(',')
    .filter(Boolean);
  const metadataRole = (user?.publicMetadata as Record<string, unknown> | undefined)?.role;
  const isSuperAdmin = (!!user && superAdminIds.includes(user.id)) || metadataRole === 'super_admin';

  useEffect(() => {
    if (!isLoaded || !user || isSuperAdmin) return;
    router.replace('/');
  }, [isLoaded, user, isSuperAdmin, router]);

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
    }
    router.replace('/sign-in');
  };

  if (!isLoaded || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-0">
        <div
          className="h-9 w-9 animate-spin rounded-full border-2 border-border border-t-brand-primary"
          role="status"
          aria-label="Cargando panel de administración"
        />
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface-0 p-6 text-center text-text-primary">
        <h1 className="text-2xl font-bold font-display text-text-primary">Acceso Denegado</h1>
        <p className="max-w-sm text-sm text-text-secondary">
          Esta sección es exclusiva del Super Admin de la plataforma.
        </p>
        <a
          href="/"
          className={cn(
            'mt-2 inline-flex items-center justify-center rounded-xl bg-brand-primary px-5 py-2.5 text-sm font-bold text-text-inverse shadow hover:bg-brand-primary-hover transition-colors',
            FOCUS_RING
          )}
        >
          Volver al inicio
        </a>
      </div>
    );
  }

  const displayName =
    user.firstName || user.primaryEmailAddress?.emailAddress?.split('@')[0] || 'Admin';
  const avatarUrl = user.imageUrl;

  return (
    <div className="min-h-screen bg-surface-0 text-text-primary selection:bg-brand-primary/30 selection:text-text-primary">
      {/* Desktop Sidebar */}
      <FitFlowSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebar}
        onSignOut={handleSignOut}
      />

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm"
          />
          <aside
            aria-label="Navegación del panel móvil"
            className="fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col border-r border-border bg-surface-0"
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-primary/15 ring-1 ring-brand-primary/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/images/icon/icon_mr_rp.png" alt="MR Training" className="h-5 w-5 object-contain" />
                </div>
                <span className="font-display text-base font-extrabold uppercase tracking-wide text-text-primary">
                  MR <span className="text-brand-primary">Training</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1 text-text-secondary hover:text-text-primary"
              >
                <X size={20} />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {FITFLOW_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/admin/dashboard' && pathname.startsWith(item.href)) ||
                  (item.href === '/admin/dashboard' && pathname === '/admin');

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors',
                      isActive
                        ? 'bg-brand-primary/15 text-text-primary font-bold ring-1 ring-brand-primary/25'
                        : 'text-text-secondary hover:bg-surface-3 hover:text-text-primary'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        size={18}
                        className={isActive ? 'text-brand-primary' : 'text-text-secondary'}
                      />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[10px] font-bold text-text-primary">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-border p-4">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-error hover:bg-surface-3"
              >
                <LogOut size={16} /> Cerrar Sesión
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={cn(
          'transition-[padding] duration-300 ease-out',
          sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-[260px]'
        )}
      >
        {/* Top Header */}
        <FitFlowHeader
          displayName={displayName}
          avatarUrl={avatarUrl}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onSignOut={handleSignOut}
          onToggleMobileMenu={() => setMobileMenuOpen(true)}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
        />

        {/* Page Content Viewport */}
        <main className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-[calc(100vh-80px)]">
          {children}
        </main>
      </div>

      {/* Global Command Palette (⌘K) */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
      />
    </div>
  );
}
