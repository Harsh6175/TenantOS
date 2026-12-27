import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Pencil, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useRBAC } from '@/context/RBACContext';
import { useTenant } from '@/context/TenantContext';
import { PERMISSION_CATALOG } from '@/lib/permissions';
import { Permission, PermissionDefinition, Role } from '@/types/saas';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { RoleCard } from '@/components/shared/RoleCard';
import { StatusAlert, StatusBanner } from '@/components/shared/StatusAlert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

type AccessLevel = 'custom' | 'viewer' | 'manager' | 'admin';

const MATRIX_PERMISSION_LABELS: Array<{ key: Permission; label: string }> = [
  { key: 'dashboard:view', label: 'View Dashboard' },
  { key: 'users:read', label: 'View Users' },
  { key: 'users:invite', label: 'Invite Users' },
  { key: 'users:update_role', label: 'Edit Users' },
  { key: 'users:remove', label: 'Delete Users' },
  { key: 'roles:update', label: 'Manage Roles' },
  { key: 'branding:write', label: 'Manage Branding' },
  { key: 'billing:read', label: 'View Billing' },
  { key: 'billing:manage', label: 'Edit Billing' },
  { key: 'audit:read', label: 'View Audit Logs' },
];

const MATRIX_PERMISSIONS: PermissionDefinition[] = MATRIX_PERMISSION_LABELS.map(
  ({ key, label }) => ({
    ...PERMISSION_CATALOG.find((item) => item.key === key)!,
    label,
  })
);

export function RolesPage() {
  const { snapshot } = useTenant();
  const { can, createRole, updateRolePermissions, updateRoleDetails, deleteRole } = useRBAC();

  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftPermissions, setDraftPermissions] = useState<Permission[]>([]);
  const matrixRef = useRef<HTMLDivElement>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAccessLevel, setNewAccessLevel] = useState<AccessLevel>('custom');
  const [newPerms, setNewPerms] = useState<Permission[]>(['dashboard:view']);
  const [createError, setCreateError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingRole, setDeletingRole] = useState<Role | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<StatusBanner | null>(null);

  const groupedCatalog = useMemo(() => {
    const groups = new Map<PermissionDefinition['resource'], PermissionDefinition[]>();
    for (const item of MATRIX_PERMISSIONS) {
      const list = groups.get(item.resource) || [];
      list.push(item);
      groups.set(item.resource, list);
    }
    return Array.from(groups.entries());
  }, []);

  const roles = snapshot?.roles || [];
  const members = snapshot?.members || [];
  const activeRole = roles.find((r) => r.id === selectedRoleId) || roles[0];

  const presetPermissions = (level: AccessLevel): Permission[] => {
    if (level === 'custom') return ['dashboard:view'];
    const baseline = roles.find((r) => r.isSystem && r.name.toLowerCase() === level);
    return baseline ? [...baseline.permissions] : ['dashboard:view'];
  };

  const resetCreateForm = () => {
    setNewName('');
    setNewDesc('');
    setNewAccessLevel('custom');
    setNewPerms(['dashboard:view']);
    setCreateError(null);
  };

  const closeCreateModal = () => {
    setCreateOpen(false);
    resetCreateForm();
  };

  const handleAccessLevelChange = (level: AccessLevel) => {
    setNewAccessLevel(level);
    setNewPerms(presetPermissions(level));
    setCreateError(null);
  };

  useEffect(() => {
    if (activeRole) {
      setDraftPermissions(activeRole.permissions);
    }
  }, [activeRole?.id, activeRole?.permissions]);

  const hasUnsavedChanges = useMemo(() => {
    if (!activeRole) return false;
    const savedSet = new Set(activeRole.permissions);
    if (savedSet.size !== draftPermissions.length) return true;
    return draftPermissions.some((p) => !savedSet.has(p));
  }, [activeRole?.permissions, draftPermissions]);

  if (!snapshot || !activeRole) return null;

  const canEditMatrix = can('roles:update') && !activeRole.isSystem;

  const handleToggleDraft = (perm: Permission, enabled: boolean) => {
    if (!canEditMatrix) return;
    setDraftPermissions((prev) =>
      enabled ? Array.from(new Set([...prev, perm])) : prev.filter((p) => p !== perm)
    );
  };

  const handleSavePermissions = async () => {
    if (!canEditMatrix || !hasUnsavedChanges) return;
    setSaving(true);
    setFeedback({ type: 'loading', text: `Saving permission matrix for "${activeRole.name}"...` });
    try {
      await updateRolePermissions(activeRole.id, draftPermissions);
      setFeedback({
        type: 'ok',
        text: `Saved ${draftPermissions.length} permission(s) for "${activeRole.name}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save permissions',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const trimmedName = newName.trim();
    if (!trimmedName) {
      setCreateError('Role name is required.');
      return;
    }
    if (roles.some((r) => r.name.toLowerCase() === trimmedName.toLowerCase())) {
      setCreateError(`Role "${trimmedName}" already exists in this tenant.`);
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const created = await createRole(trimmedName, newDesc, newPerms);
      setSelectedRoleId(created.id);
      closeCreateModal();
      setFeedback({ type: 'ok', text: `Created custom role "${created.name}".` });
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create role');
    } finally {
      setSaving(false);
    }
  };

  const closeEditModal = () => {
    setEditOpen(false);
    setEditingRole(null);
    setEditError(null);
  };

  const openEditModal = (role: Role = activeRole) => {
    setSelectedRoleId(role.id);
    setEditingRole(role);
    setEditName(role.name);
    setEditDesc(role.description);
    setEditError(null);
    setEditOpen(true);
  };

  const handleManagePermissions = (role: Role) => {
    setSelectedRoleId(role.id);
    matrixRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleEditRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    const target = editingRole || activeRole;
    if (!target) return;

    const trimmedName = editName.trim();
    const trimmedDesc = editDesc.trim();
    if (!trimmedName) {
      setEditError('Role name is required.');
      return;
    }
    if (!trimmedDesc) {
      setEditError('Description is required.');
      return;
    }
    if (target.isSystem && trimmedName.toLowerCase() !== target.name.toLowerCase()) {
      setEditError(`"${target.name}" is a system role; its name cannot be changed.`);
      return;
    }
    if (
      !target.isSystem &&
      trimmedName.toLowerCase() !== target.name.toLowerCase() &&
      roles.some((r) => r.id !== target.id && r.name.toLowerCase() === trimmedName.toLowerCase())
    ) {
      setEditError(`Role "${trimmedName}" already exists in this tenant.`);
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await updateRoleDetails(target.id, {
        name: trimmedName,
        description: trimmedDesc,
      });
      closeEditModal();
      setFeedback({ type: 'ok', text: `Updated role details for "${trimmedName}".` });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update role details');
    } finally {
      setSaving(false);
    }
  };

  const openDeleteConfirm = (role: Role) => {
    if (!can('roles:delete') || role.isSystem) return;
    const assignedCount = members.filter((m) => m.roleId === role.id).length;
    if (assignedCount > 0) {
      setFeedback({
        type: 'err',
        text: `Cannot delete "${role.name}" — ${assignedCount} user${assignedCount === 1 ? '' : 's'} still assigned. Reassign those users to another role first.`,
      });
      return;
    }
    setSelectedRoleId(role.id);
    setDeletingRole(role);
    setFeedback(null);
    setDeleteConfirmOpen(true);
  };

  const confirmDeleteRole = async () => {
    const target = deletingRole;
    if (!target || target.isSystem) return;
    setSaving(true);
    setFeedback(null);
    try {
      await deleteRole(target.id);
      setSelectedRoleId(roles.find((r) => r.id !== target.id)?.id || '');
      setDeleteConfirmOpen(false);
      setDeletingRole(null);
      setFeedback({ type: 'ok', text: `Deleted custom role "${target.name}".` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete role',
      });
      setDeleteConfirmOpen(false);
      setDeletingRole(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Roles & Granular RBAC</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage baseline system roles (Admin, Manager, Viewer) and create custom tenant-scoped
            permission sets.
          </p>
        </div>

        {can('roles:create') && (
          <Dialog
            open={createOpen}
            onOpenChange={(open) => {
              setCreateOpen(open);
              if (!open) resetCreateForm();
            }}
          >
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4" />
                Create Role
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create Custom Role</DialogTitle>
                <DialogDescription>
                  Define a least-privilege role scoped exclusively to {snapshot.tenant.name}.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateRole} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="role-name">Role Name</Label>
                  <Input
                    id="role-name"
                    required
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      setCreateError(null);
                    }}
                    placeholder="e.g. Security Analyst, Brand Editor"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="role-desc">Description</Label>
                  <Textarea
                    id="role-desc"
                    rows={3}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="What responsibilities this role covers (optional)"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="role-access-level">Access Level</Label>
                  <Select
                    value={newAccessLevel}
                    onValueChange={(val) => handleAccessLevelChange(val as AccessLevel)}
                  >
                    <SelectTrigger id="role-access-level" aria-label="Access level">
                      <SelectValue placeholder="Choose a starting access level" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="custom">Custom — Dashboard view only</SelectItem>
                      <SelectItem value="viewer">Viewer — Read-only baseline</SelectItem>
                      <SelectItem value="manager">Manager — Operational baseline</SelectItem>
                      <SelectItem value="admin">Admin — Full access</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    Pre-fills the permissions below; toggle any switch to fine-tune access.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Initial Permissions ({newPerms.length} selected)</Label>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-brand border border-border p-3">
                    {PERMISSION_CATALOG.map((p) => {
                      const checked = newPerms.includes(p.key);
                      return (
                        <label
                          key={p.key}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 hover:bg-muted/60"
                        >
                          <div>
                            <span className="text-xs font-medium">{p.label}</span>
                            <code className="ml-2 font-mono text-[11px] text-muted-foreground">
                              {p.key}
                            </code>
                          </div>
                          <Switch
                            checked={checked}
                            onCheckedChange={(val) =>
                              setNewPerms((prev) =>
                                val ? [...prev, p.key] : prev.filter((k) => k !== p.key)
                              )
                            }
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
                {createError && (
                  <div
                    role="alert"
                    className="rounded-brand border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                  >
                    {createError}
                  </div>
                )}
                <DialogFooter className="gap-2 sm:gap-0">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={closeCreateModal}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Creating...' : 'Create Role'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <StatusAlert status={feedback} onDismiss={() => setFeedback(null)} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Role Cards */}
        <div className="grid gap-3 md:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
          {roles.map((r) => (
            <RoleCard
              key={r.id}
              role={r}
              memberCount={members.filter((m) => m.roleId === r.id).length}
              selected={activeRole.id === r.id}
              canEdit={can('roles:update')}
              canDelete={can('roles:delete')}
              onSelect={setSelectedRoleId}
              onEditRole={openEditModal}
              onManagePermissions={handleManagePermissions}
              onDeleteRole={openDeleteConfirm}
            />
          ))}
        </div>

        {/* Permission Matrix */}
        <Card ref={matrixRef} className="lg:col-span-8">
          <CardHeader className="border-b border-border pb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-lg">{activeRole.name} Permission Matrix</CardTitle>
                  {activeRole.isSystem && (
                    <Badge variant="outline" className="gap-1 text-[11px]">
                      <Lock className="h-3 w-3" />
                      Locked Baseline
                    </Badge>
                  )}
                  {hasUnsavedChanges && (
                    <Badge variant="warning" className="text-[11px]">
                      Unsaved Changes
                    </Badge>
                  )}
                </div>
                <CardDescription className="mt-1">{activeRole.description}</CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {can('roles:update') && !activeRole.isSystem && (
                  <Button variant="outline" size="sm" onClick={() => openEditModal(activeRole)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Role
                  </Button>
                )}

                {!activeRole.isSystem && can('roles:delete') && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-red-600 hover:text-red-700"
                    onClick={() => openDeleteConfirm(activeRole)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Role
                  </Button>
                )}
              </div>
            </div>

            {canEditMatrix ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-brand border border-border bg-muted/40 px-3 py-2">
                <span className="text-xs text-muted-foreground">
                  {hasUnsavedChanges
                    ? `${draftPermissions.length} permissions staged — save to apply across routes & nav.`
                    : `${draftPermissions.length} active permission(s) synced.`}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!hasUnsavedChanges || saving}
                    onClick={() => setDraftPermissions(activeRole.permissions)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Discard
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!hasUnsavedChanges || saving}
                    onClick={() => void handleSavePermissions()}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Saving...' : 'Save Permissions'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-2 rounded-brand border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                {activeRole.isSystem
                  ? `System role "${activeRole.name}" permissions are locked to preserve baseline RBAC.`
                  : 'You need roles:update permission to edit this permission matrix.'}
              </div>
            )}
          </CardHeader>

          <CardContent className="space-y-6 pt-5">
            {groupedCatalog.map(([resource, perms]) => (
              <div key={resource} className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {resource}
                </h4>
                <div className="divide-y divide-border rounded-brand border border-border">
                  {perms.map((p) => {
                    const enabled = draftPermissions.includes(p.key);
                    return (
                      <div
                        key={p.key}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-foreground">
                              {p.label}
                            </span>
                            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                              {p.key}
                            </code>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">{p.description}</p>
                        </div>
                        <Switch
                          aria-label={`Toggle ${p.label} for ${activeRole.name}`}
                          checked={enabled}
                          disabled={!canEditMatrix || saving}
                          onCheckedChange={(val) => handleToggleDraft(p.key, val)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Edit Role Details Dialog */}
      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) {
            setEditingRole(null);
            setEditError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Role Details</DialogTitle>
            <DialogDescription>
              {editingRole?.isSystem
                ? 'System role names are locked to preserve baseline RBAC; you can customize its workspace description.'
                : 'Rename this custom role or update its operational description.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditRoleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-role-name">Role Name</Label>
              <Input
                id="edit-role-name"
                required
                disabled={editingRole?.isSystem}
                aria-invalid={Boolean(editError && !editName.trim())}
                value={editName}
                onChange={(e) => {
                  setEditName(e.target.value);
                  setEditError(null);
                }}
                placeholder="e.g. Security Analyst"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-role-desc">Description</Label>
              <Textarea
                id="edit-role-desc"
                rows={3}
                required
                aria-invalid={Boolean(editError && !editDesc.trim())}
                value={editDesc}
                onChange={(e) => {
                  setEditDesc(e.target.value);
                  setEditError(null);
                }}
                placeholder="What responsibilities this role covers"
              />
            </div>
            {editError && (
              <div
                role="alert"
                className="rounded-brand border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {editError}
              </div>
            )}
            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" disabled={saving} onClick={closeEditModal}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Role Details'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Role Confirmation */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={(open) => {
          setDeleteConfirmOpen(open);
          if (!open) setDeletingRole(null);
        }}
        title={`Delete Custom Role "${deletingRole?.name || activeRole.name}"?`}
        description={`"${deletingRole?.name || activeRole.name}" will be permanently removed from ${snapshot.tenant.name}. Roles with assigned members cannot be deleted until those users are reassigned.`}
        confirmLabel="Delete Role"
        loading={saving}
        onConfirm={confirmDeleteRole}
      />
    </div>
  );
}
