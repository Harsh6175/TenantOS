import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useTenant } from '@/context/TenantContext';
import { hasAnyPermission, hasPermission } from '@/lib/permissions';
import { saasService } from '@/services/saasService';
import { Permission, Role } from '@/types/saas';

interface RBACContextValue {
  activeRole: Role | null;
  effectiveRole: Role | null;
  effectivePermissions: Permission[];
  isSimulatingRole: boolean;
  setSimulatedRoleId: (roleId: string | null) => void;
  can: (required?: Permission | Permission[]) => boolean;
  canAny: (anyOf: Permission[]) => boolean;
  createRole: (name: string, description: string, permissions: Permission[]) => Promise<Role>;
  updateRolePermissions: (roleId: string, permissions: Permission[]) => Promise<void>;
  updateRoleDetails: (roleId: string, updates: { name: string; description: string }) => Promise<Role>;
  deleteRole: (roleId: string) => Promise<void>;
}

const RBACContext = createContext<RBACContextValue | undefined>(undefined);

export function RBACProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const { snapshot, refreshSnapshot } = useTenant();
  const [simulatedRoleId, setSimulatedRoleId] = useState<string | null>(null);

  // Reset simulation whenever active tenant or user changes
  useEffect(() => {
    setSimulatedRoleId(null);
  }, [session?.claims.tenantId, session?.user.id]);

  const activeRole = useMemo<Role | null>(() => {
    if (!session || !snapshot) return null;
    const member = snapshot.members.find((m) => m.userId === session.user.id);
    const roleId = member?.roleId || session.claims.roleId;
    return snapshot.roles.find((r) => r.id === roleId) || null;
  }, [session, snapshot]);

  const effectiveRole = useMemo<Role | null>(() => {
    if (!snapshot || !activeRole) return activeRole;
    if (!simulatedRoleId || activeRole.name !== 'Admin') return activeRole;
    return snapshot.roles.find((r) => r.id === simulatedRoleId) || activeRole;
  }, [snapshot, activeRole, simulatedRoleId]);

  const effectivePermissions = useMemo<Permission[]>(() => {
    return effectiveRole?.permissions || [];
  }, [effectiveRole]);

  const can = useCallback(
    (required?: Permission | Permission[]) =>
      hasPermission(effectivePermissions, required),
    [effectivePermissions]
  );

  const canAny = useCallback(
    (anyOf: Permission[]) => hasAnyPermission(effectivePermissions, anyOf),
    [effectivePermissions]
  );

  const createRole = useCallback(
    async (name: string, description: string, permissions: Permission[]) => {
      if (!session) throw new Error('Not authenticated');
      const created = await saasService.createRole(session, name, description, permissions);
      await refreshSnapshot();
      return created;
    },
    [session, refreshSnapshot]
  );

  const updateRolePermissions = useCallback(
    async (roleId: string, permissions: Permission[]) => {
      if (!session) throw new Error('Not authenticated');
      await saasService.updateRolePermissions(session, roleId, permissions);
      await refreshSnapshot();
    },
    [session, refreshSnapshot]
  );

  const updateRoleDetails = useCallback(
    async (roleId: string, updates: { name: string; description: string }) => {
      if (!session) throw new Error('Not authenticated');
      const updated = await saasService.updateRoleDetails(session, roleId, updates);
      await refreshSnapshot();
      return updated;
    },
    [session, refreshSnapshot]
  );

  const deleteRole = useCallback(
    async (roleId: string) => {
      if (!session) throw new Error('Not authenticated');
      await saasService.deleteRole(session, roleId);
      await refreshSnapshot();
    },
    [session, refreshSnapshot]
  );

  return (
    <RBACContext.Provider
      value={{
        activeRole,
        effectiveRole,
        effectivePermissions,
        isSimulatingRole: Boolean(
          simulatedRoleId && activeRole?.name === 'Admin' && effectiveRole?.id !== activeRole.id
        ),
        setSimulatedRoleId,
        can,
        canAny,
        createRole,
        updateRolePermissions,
        updateRoleDetails,
        deleteRole,
      }}
    >
      {children}
    </RBACContext.Provider>
  );
}

export function useRBAC(): RBACContextValue {
  const ctx = useContext(RBACContext);
  if (!ctx) throw new Error('useRBAC must be used inside RBACProvider');
  return ctx;
}
