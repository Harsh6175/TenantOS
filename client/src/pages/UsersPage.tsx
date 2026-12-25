import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle,
  Copy,
  MailPlus,
  Pencil,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useRBAC } from '@/context/RBACContext';
import { useTenant } from '@/context/TenantContext';
import { formatRelativeTime } from '@/lib/utils';
import { saasService } from '@/services/saasService';
import { TenantMember } from '@/types/saas';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusAlert, StatusBanner } from '@/components/shared/StatusAlert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function UsersPage() {
  const { session } = useAuth();
  const { snapshot, refreshSnapshot } = useTenant();
  const { can } = useRBAC();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'suspended'>(
    'all'
  );

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const [editingMember, setEditingMember] = useState<TenantMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editRoleId, setEditRoleId] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<TenantMember | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<TenantMember | null>(null);
  const [mutating, setMutating] = useState(false);
  const [feedback, setFeedback] = useState<StatusBanner | null>(null);

  useEffect(() => {
    setRoleFilter('all');
  }, [snapshot?.tenant.id]);

  if (!snapshot || !session) return null;

  const { members, invitations, roles, tenant } = snapshot;

  const roleNameById = (roleId: string) =>
    roles.find((r) => r.id === roleId)?.name || 'Unknown';

  const statusLabel = (status: TenantMember['status']) =>
    status === 'active' ? 'Active' : status === 'pending' ? 'Pending' : 'Inactive';

  const filteredMembers = members.filter((m) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      m.name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q);
    const matchesRole = roleFilter === 'all' || m.roleId === roleFilter;
    const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const openEditModal = (m: TenantMember) => {
    setEditingMember(m);
    setEditName(m.name);
    setEditEmail(m.email);
    setEditTitle(m.title);
    setEditRoleId(m.roleId);
    setEditError(null);
  };

  const closeEditModal = () => {
    setEditingMember(null);
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    if (!editingMember) return;

    const trimmedName = editName.trim();
    const trimmedEmail = editEmail.trim().toLowerCase();
    if (!trimmedName) {
      setEditError('Full name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEditError('Please enter a valid email address.');
      return;
    }
    if (!editRoleId) {
      setEditError('Please select a role.');
      return;
    }
    if (
      members.some(
        (m) =>
          m.id !== editingMember.id && m.email.toLowerCase() === trimmedEmail
      )
    ) {
      setEditError('Another user already uses this email address.');
      return;
    }

    setMutating(true);
    setFeedback({ type: 'loading', text: `Saving changes for ${trimmedEmail}...` });
    try {
      const updated = await saasService.updateMemberProfile(session, editingMember.id, {
        name: trimmedName,
        email: trimmedEmail,
        roleId: editRoleId,
        title: editTitle.trim() || undefined,
      });
      await refreshSnapshot();
      closeEditModal();
      setFeedback({
        type: 'ok',
        text: `Updated ${updated.name} (${updated.email} · ${roleNameById(updated.roleId)} · JWT v${updated.tokenVersion}).`,
      });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setMutating(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);

    const trimmedName = inviteName.trim();
    const trimmedEmail = inviteEmail.trim();
    const chosenRoleId =
      inviteRoleId || roles.find((r) => r.name === 'Viewer')?.id || roles[0]?.id;

    if (!trimmedName) {
      setInviteError('Full name is required.');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setInviteError('Please enter a valid work email address.');
      return;
    }
    if (!chosenRoleId) {
      setInviteError('Please select a role.');
      return;
    }

    setMutating(true);
    setFeedback(null);
    try {
      const res = await saasService.inviteUser(session, trimmedEmail, chosenRoleId, trimmedName);
      setInviteName('');
      setInviteEmail('');
      setInviteRoleId('');
      setGeneratedToken(res.rawToken);
      await refreshSnapshot();
      setFeedback({
        type: 'ok',
        text: `Invitation sent to ${trimmedName} (${res.invitation.email}). Added to users table with Pending status.`,
      });
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Failed to invite user');
    } finally {
      setMutating(false);
    }
  };

  const handleRoleChange = async (memberId: string, nextRoleId: string) => {
    setMutating(true);
    setFeedback(null);
    try {
      const updated = await saasService.updateMemberRole(session, memberId, nextRoleId);
      await refreshSnapshot();
      setFeedback({
        type: 'ok',
        text: `Updated role for ${updated.email} (JWT tokenVersion -> v${updated.tokenVersion})`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update role',
      });
    } finally {
      setMutating(false);
    }
  };

  const handleToggleStatus = async (memberId: string) => {
    setMutating(true);
    setFeedback(null);
    try {
      const updated = await saasService.toggleMemberStatus(session, memberId);
      await refreshSnapshot();
      setFeedback({
        type: 'ok',
        text: `${updated.email} is now ${statusLabel(updated.status)} (JWT tokenVersion -> v${updated.tokenVersion})`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to change status',
      });
    } finally {
      setMutating(false);
    }
  };

  const requestStatusToggle = (member: TenantMember) => {
    if (member.status === 'active') {
      setDeactivateTarget(member);
      return;
    }
    void handleToggleStatus(member.id);
  };

  const confirmDeactivateMember = async () => {
    if (!deactivateTarget) return;
    await handleToggleStatus(deactivateTarget.id);
    setDeactivateTarget(null);
  };

  const confirmDeleteMember = async () => {
    if (!deleteTarget) return;
    setMutating(true);
    setFeedback(null);
    try {
      await saasService.removeMember(session, deleteTarget.id);
      await refreshSnapshot();
      setFeedback({
        type: 'ok',
        text: `Removed ${deleteTarget.name} (${deleteTarget.email}) from ${tenant.name}.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove member',
      });
    } finally {
      setMutating(false);
    }
  };

  const handleAcceptInvite = async (invitationId: string) => {
    setMutating(true);
    setFeedback(null);
    try {
      const member = await saasService.acceptInvitation(session, invitationId);
      await refreshSnapshot();
      setFeedback({
        type: 'ok',
        text: `${member.email} joined ${tenant.name} as ${roleNameById(member.roleId)}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to accept invitation',
      });
    } finally {
      setMutating(false);
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    setMutating(true);
    setFeedback(null);
    try {
      await saasService.revokeInvitation(session, invitationId);
      await refreshSnapshot();
      setFeedback({ type: 'ok', text: 'Invitation revoked.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to revoke invitation',
      });
    } finally {
      setMutating(false);
    }
  };

  const copyInviteLink = () => {
    if (!generatedToken) return;
    const url = `${window.location.origin}/accept-invite?token=${generatedToken}`;
    void navigator.clipboard.writeText(url);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users & Invitations</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage workspace seats ({members.length}/{tenant.seatsLimit}), role bindings, and
            expiring invitation tokens.
          </p>
        </div>

        {can('users:invite') && (
          <Dialog
            open={inviteOpen}
            onOpenChange={(open) => {
              setInviteOpen(open);
              if (!open) {
                setGeneratedToken(null);
                setCopiedToken(false);
                setInviteError(null);
              }
            }}
          >
            <DialogTrigger asChild>
              <Button size="sm">
                <MailPlus className="h-4 w-4" />
                Invite User
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Invite User to {tenant.branding.companyName}</DialogTitle>
                <DialogDescription>
                  Send a workspace invitation and add the user with Pending status.
                </DialogDescription>
              </DialogHeader>

              {!generatedToken ? (
                <form onSubmit={handleInviteSubmit} noValidate className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="invite-name">Full Name</Label>
                    <Input
                      id="invite-name"
                      type="text"
                      required
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="Alex Rivera"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="invite-email">Email Address</Label>
                    <Input
                      id="invite-email"
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="colleague@company.io"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Role</Label>
                    <Select
                      value={inviteRoleId || roles.find((r) => r.name === 'Viewer')?.id || ''}
                      onValueChange={setInviteRoleId}
                    >
                      <SelectTrigger aria-label="Select role for invited user">
                        <SelectValue placeholder="Choose role" />
                      </SelectTrigger>
                      <SelectContent>
                        {roles.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {inviteError && (
                    <div
                      role="alert"
                      className="rounded-brand border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                    >
                      {inviteError}
                    </div>
                  )}
                  <DialogFooter className="gap-2 sm:gap-0">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={mutating}
                      onClick={() => {
                        setInviteError(null);
                        setInviteOpen(false);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={mutating}>
                      {mutating ? 'Sending...' : 'Send Invitation'}
                    </Button>
                  </DialogFooter>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-brand border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    Copy this invite URL now. Only a masked preview and SHA-256 hash are stored.
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      className="font-mono text-xs"
                      value={`${window.location.origin}/accept-invite?token=${generatedToken}`}
                    />
                    <Button type="button" variant="outline" size="icon" onClick={copyInviteLink}>
                      {copiedToken ? (
                        <Check className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <DialogFooter className="gap-2 sm:gap-0">
                    <Button variant="outline" asChild>
                      <a
                        href={`/accept-invite?token=${encodeURIComponent(generatedToken)}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open Invite Page
                      </a>
                    </Button>
                    <Button
                      onClick={() => {
                        setGeneratedToken(null);
                        setInviteOpen(false);
                      }}
                    >
                      Done
                    </Button>
                  </DialogFooter>
                </div>
              )}
            </DialogContent>
          </Dialog>
        )}
      </div>

      <StatusAlert status={feedback} onDismiss={() => setFeedback(null)} />

      <Tabs defaultValue="members">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="members">Members ({members.length})</TabsTrigger>
            <TabsTrigger value="invitations">Invitations ({invitations.length})</TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or email..."
                className="h-8 pl-8 text-xs"
                aria-label="Search users by name or email"
              />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="h-8 w-36 text-xs" aria-label="Filter users by role">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                {roles.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(v) =>
                setStatusFilter(v as 'all' | 'active' | 'pending' | 'suspended')
              }
            >
              <SelectTrigger className="h-8 w-32 text-xs">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="suspended">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <TabsContent value="members">
          <Card>
            {filteredMembers.length === 0 ? (
              <EmptyState
                title="No users found"
                description="No users match your search. Try a different name or email, or clear filters."
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      setRoleFilter('all');
                      setStatusFilter('all');
                    }}
                  >
                    Reset Filters
                  </Button>
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Token Ver.</TableHead>
                    <TableHead>Last Active</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMembers.map((m) => {
                    const isSelf = m.userId === session.user.id;
                    return (
                      <TableRow key={m.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                              {m.name
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                            <div>
                              <p className="font-medium text-foreground">
                                {m.name}{' '}
                                {isSelf && (
                                  <Badge variant="outline" className="ml-1 text-[10px]">
                                    You
                                  </Badge>
                                )}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {m.email} · {m.title}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {can('users:update_role') ? (
                            <Select
                              disabled={mutating}
                              value={m.roleId}
                              onValueChange={(val) => void handleRoleChange(m.id, val)}
                            >
                              <SelectTrigger className="h-8 w-36 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {roles.map((r) => (
                                  <SelectItem key={r.id} value={r.id}>
                                    {r.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant="outline">
                              <Shield className="h-3 w-3" />
                              {roleNameById(m.roleId)}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              m.status === 'active'
                                ? 'success'
                                : m.status === 'pending'
                                ? 'warning'
                                : 'destructive'
                            }
                          >
                            {statusLabel(m.status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          v{m.tokenVersion}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatRelativeTime(m.lastActiveAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            {can('users:update_role') && (
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Edit user profile"
                                disabled={mutating}
                                onClick={() => openEditModal(m)}
                              >
                                <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                              </Button>
                            )}
                            {can('users:suspend') && !isSelf && m.status !== 'pending' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={mutating}
                                title={
                                  m.status === 'active' ? 'Deactivate user' : 'Activate user'
                                }
                                aria-label={
                                  m.status === 'active' ? 'Deactivate user' : 'Activate user'
                                }
                                onClick={() => requestStatusToggle(m)}
                              >
                                {m.status === 'active' ? (
                                  <UserX className="h-4 w-4 text-amber-600" />
                                ) : (
                                  <UserCheck className="h-4 w-4 text-emerald-600" />
                                )}
                              </Button>
                            )}
                            {can('users:remove') && !isSelf && (
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={mutating}
                                title="Delete user"
                                aria-label="Delete user"
                                onClick={() => setDeleteTarget(m)}
                              >
                                <Trash2 className="h-4 w-4 text-red-600" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="invitations">
          <Card>
            <CardHeader>
              <CardTitle>Tenant Invitation Ledger</CardTitle>
              <CardDescription>
                Pending, accepted, and revoked invitations isolated to {tenant.name}.
              </CardDescription>
            </CardHeader>
            {invitations.length === 0 ? (
              <EmptyState
                title="No invitations recorded"
                description="Use Invite Member to generate an expiring workspace invitation token."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invitee Email</TableHead>
                    <TableHead>Assigned Role</TableHead>
                    <TableHead>Token Preview</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invitations.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell>
                        <p className="font-medium">{inv.email}</p>
                        <p className="text-xs text-muted-foreground">
                          Invited by {inv.invitedByEmail}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{roleNameById(inv.roleId)}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {inv.tokenPreview}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            inv.status === 'pending'
                              ? 'warning'
                              : inv.status === 'accepted'
                              ? 'success'
                              : 'destructive'
                          }
                        >
                          {inv.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(inv.expiresAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        {inv.status === 'pending' && can('users:invite') && (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={mutating}
                              className="text-xs text-emerald-700 hover:text-emerald-800"
                              onClick={() => void handleAcceptInvite(inv.id)}
                            >
                              <CheckCircle className="h-3.5 w-3.5" />
                              Simulate Join
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={mutating}
                              className="text-xs text-red-600 hover:text-red-700"
                              onClick={() => void handleRevokeInvite(inv.id)}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Revoke
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit User Modal */}
      <Dialog
        open={Boolean(editingMember)}
        onOpenChange={(open) => {
          if (!open) closeEditModal();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Workspace Member</DialogTitle>
            <DialogDescription>
              Update details and role assignment for{' '}
              <span className="font-mono text-xs">{editingMember?.name}</span>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-member-name">Full Name</Label>
              <Input
                id="edit-member-name"
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-member-email">Email Address</Label>
              <Input
                id="edit-member-email"
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-member-title">Job Title</Label>
              <Input
                id="edit-member-title"
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="e.g. Platform Engineer"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Assigned RBAC Role</Label>
              <Select value={editRoleId} onValueChange={setEditRoleId}>
                <SelectTrigger aria-label="Select role for edited user">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name} ({r.permissions.length} perms)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {editError && (
              <div
                role="alert"
                className="rounded-brand border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {editError}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={mutating} onClick={closeEditModal}>
                Cancel
              </Button>
              <Button type="submit" disabled={mutating}>
                {mutating ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate User Confirmation */}
      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => {
          if (!open && !mutating) setDeactivateTarget(null);
        }}
        title="Deactivate Workspace Member?"
        description={`Are you sure you want to deactivate ${deactivateTarget?.name} (${deactivateTarget?.email})? Their active JWT sessions will be invalidated immediately.`}
        confirmLabel="Deactivate User"
        loading={mutating}
        onConfirm={confirmDeactivateMember}
      />

      {/* Delete User Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Remove Workspace Member?"
        description={`Are you sure you want to remove ${deleteTarget?.name} (${deleteTarget?.email}) from ${tenant.name}? Their active JWT sessions will be invalidated immediately.`}
        confirmLabel="Remove Member"
        loading={mutating}
        onConfirm={confirmDeleteMember}
      />
    </div>
  );
}
