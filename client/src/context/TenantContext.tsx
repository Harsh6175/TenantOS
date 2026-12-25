import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getContrastForeground, hexToTint } from '@/lib/utils';
import { saasService } from '@/services/saasService';
import { PlanTier, RadiusPreset, TenantBranding, TenantSnapshot } from '@/types/saas';

interface TenantContextValue {
  snapshot: TenantSnapshot | null;
  isLoading: boolean;
  error: string | null;
  refreshSnapshot: () => Promise<void>;
  updateBranding: (branding: TenantBranding) => Promise<void>;
  changePlan: (plan: PlanTier) => Promise<void>;
  payInvoice: (invoiceId: string) => Promise<void>;
  simulateTraffic: (requestsCount?: number) => Promise<void>;
}

const TenantContext = createContext<TenantContextValue | undefined>(undefined);

const RADIUS_MAP: Record<RadiusPreset, string> = {
  sharp: '0.25rem',
  soft: '0.5rem',
  round: '0.875rem',
};

export function applyBrandingToRoot(branding?: TenantBranding) {
  const root = document.documentElement;
  if (!branding) {
    root.style.setProperty('--brand-primary', '#0F172A');
    root.style.setProperty('--brand-primary-fg', '#FFFFFF');
    root.style.setProperty('--brand-accent', '#0284C7');
    root.style.setProperty('--brand-accent-fg', '#FFFFFF');
    root.style.setProperty('--brand-tint', 'rgba(2, 132, 199, 0.08)');
    root.style.setProperty('--brand-radius', '0.5rem');
    root.style.setProperty('--background', '210 20% 98%');
    root.style.setProperty('--card', '0 0% 100%');
    root.style.setProperty('--muted', '210 25% 95%');
    root.style.setProperty('--border', '214 24% 89%');
    return;
  }

  root.style.setProperty('--brand-primary', branding.primaryColor);
  root.style.setProperty('--brand-primary-fg', getContrastForeground(branding.primaryColor));
  root.style.setProperty('--brand-accent', branding.accentColor);
  root.style.setProperty('--brand-accent-fg', getContrastForeground(branding.accentColor));
  root.style.setProperty('--brand-tint', hexToTint(branding.accentColor, 0.09));
  root.style.setProperty('--brand-radius', RADIUS_MAP[branding.radius] || '0.5rem');

  if (branding.surfaceTheme === 'slate') {
    root.style.setProperty('--background', '215 28% 94%');
    root.style.setProperty('--card', '210 33% 98%');
    root.style.setProperty('--muted', '214 24% 89%');
    root.style.setProperty('--border', '214 22% 82%');
  } else {
    root.style.setProperty('--background', '210 20% 98%');
    root.style.setProperty('--card', '0 0% 100%');
    root.style.setProperty('--muted', '210 25% 95%');
    root.style.setProperty('--border', '214 24% 89%');
  }
}

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const [snapshot, setSnapshot] = useState<TenantSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshSnapshot = useCallback(async () => {
    if (!session) {
      setSnapshot(null);
      applyBrandingToRoot(undefined);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const data = await saasService.getTenantSnapshot(session);
      setSnapshot(data);
      applyBrandingToRoot(data.tenant.branding);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tenant workspace');
    } finally {
      setIsLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void refreshSnapshot();
  }, [refreshSnapshot]);

  const updateBranding = useCallback(
    async (branding: TenantBranding) => {
      if (!session) return;
      const updated = await saasService.updateBranding(session, branding);
      applyBrandingToRoot(updated);
      await refreshSnapshot();
    },
    [session, refreshSnapshot]
  );

  const changePlan = useCallback(
    async (plan: PlanTier) => {
      if (!session) return;
      await saasService.changePlan(session, plan);
      await refreshSnapshot();
    },
    [session, refreshSnapshot]
  );

  const payInvoice = useCallback(
    async (invoiceId: string) => {
      if (!session) return;
      await saasService.payInvoice(session, invoiceId);
      await refreshSnapshot();
    },
    [session, refreshSnapshot]
  );

  const simulateTraffic = useCallback(
    async (requestsCount = 1250) => {
      if (!session) return;
      await saasService.simulateTraffic(session, requestsCount);
      await refreshSnapshot();
    },
    [session, refreshSnapshot]
  );

  return (
    <TenantContext.Provider
      value={{
        snapshot,
        isLoading,
        error,
        refreshSnapshot,
        updateBranding,
        changePlan,
        payInvoice,
        simulateTraffic,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant(): TenantContextValue {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used inside TenantProvider');
  return ctx;
}
