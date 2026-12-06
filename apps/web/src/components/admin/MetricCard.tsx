'use client';

import { ReactNode } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MetricCardProps {
  title: string;
  value: string | number;
  variation?: {
    text: string;
    isPositive?: boolean;
    isNeutral?: boolean;
  };
  icon?: ReactNode;
  subtitle?: string;
  className?: string;
  badge?: string;
}

export function MetricCard({
  title,
  value,
  variation,
  icon,
  subtitle,
  className,
  badge,
}: MetricCardProps) {
  return (
    <div
      className={cn(
        'group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-border bg-surface-1 p-5 sm:p-6 text-text-primary shadow-xl transition-all duration-200 hover:border-surface-6',
        className
      )}
    >
      {/* Top Header: Title & Icon */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm font-medium text-text-secondary">{title}</p>
          {badge && (
            <span className="inline-block rounded-full bg-brand-primary/15 px-2 py-0.5 text-[10px] font-bold text-brand-primary">
              {badge}
            </span>
          )}
        </div>
        {icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-surface-3 text-text-secondary group-hover:text-text-primary transition-colors">
            {icon}
          </div>
        )}
      </div>

      {/* Center: Big Bold Number */}
      <div className="my-3">
        <div className="text-3xl sm:text-4xl font-extrabold font-display tracking-tight text-text-primary tabular-nums">
          {value}
        </div>
        {subtitle && <p className="mt-1 text-xs text-text-secondary">{subtitle}</p>}
      </div>

      {/* Bottom: Variation trend */}
      <div className="flex items-center justify-between text-xs">
        {variation ? (
          <div
            className={cn(
              'flex items-center gap-1 font-semibold',
              variation.isNeutral
                ? 'text-text-secondary'
                : variation.isPositive !== false
                ? 'text-emerald-400'
                : 'text-rose-400'
            )}
          >
            <span>{variation.text}</span>
          </div>
        ) : (
          <span className="text-xs text-text-secondary">Actualizado en tiempo real</span>
        )}
        <div className="text-text-secondary/60 group-hover:text-text-secondary transition-colors">
          <ArrowRightLeft size={14} />
        </div>
      </div>
    </div>
  );
}
