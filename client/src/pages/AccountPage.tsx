import React, { useEffect, useState } from 'react';
import { Building2, KeyRound, RefreshCw, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useRBAC } from '@/context/RBACContext';
import { StatusAlert, StatusBanner } from '@/components/shared/StatusAlert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

export function AccountPage() {
  const { session, updateProfile, rotateSessions, switchTenant, isLoading } = useAuth();
  const { activeRole, effectivePermissions } = useRBAC();

  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [status, setStatus] = useState<StatusBanner | null>(null);

  useEffect(() => {
    if (session) {
      setName(session.user.name);
      setTitle(session.user.title);
      setMfaEnabled(session.user.mfaEnabled);
    }
  }, [session]);

  if (!session) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus({ type: 'loading', text: 'Updating account profile...' });
    try {
      await updateProfile({
        name,
        title,
        mfaEnabled,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      setCurrentPassword('');
      setNewPassword('');
      setStatus({
        type: 'ok',
        text: newPassword
          ? 'Profile and password updated. Active JWT tokenVersion rotated.'
          : 'Account profile and MFA preferences saved.',
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update profile',
      });
    }
  };

  const handleRotateSessions = async () => {
    setStatus({ type: 'loading', text: 'Rotating JWT tokenVersion...' });
    try {
      await rotateSessions();
      setStatus({
        type: 'ok',
        text: 'Rotated tokenVersion. All prior access tokens for this workspace are now invalid.',
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to rotate sessions',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Account & Session Security</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your identity profile, MFA posture, password rotation, and multi-workspace
          memberships.
        </p>
      </div>

      <StatusAlert status={status} onDismiss={() => setStatus(null)} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Profile & Password Form */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-brand-accent" />
              Identity & Credentials
            </CardTitle>
            <CardDescription>
              Signed in as <code className="font-mono text-xs">{session.user.email}</code>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="acc-name">Full Name</Label>
                  <Input
                    id="acc-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="acc-title">Job Title</Label>
                  <Input
                    id="acc-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-brand border border-border bg-muted/30 p-3.5">
                <div>
                  <p className="text-sm font-medium">Multi-Factor Authentication (MFA)</p>
                  <p className="text-xs text-muted-foreground">
                    Require hardware key or TOTP verification on workspace sign-in.
                  </p>
                </div>
                <Switch
                  aria-label="Toggle MFA"
                  checked={mfaEnabled}
                  onCheckedChange={setMfaEnabled}
                />
              </div>

              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Change Password (Optional)
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="acc-cur-pw">Current Password</Label>
                    <Input
                      id="acc-cur-pw"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Required to change password"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="acc-new-pw">New Password</Label>
                    <Input
                      id="acc-new-pw"
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 characters"
                    />
                  </div>
                </div>
              </div>

              <Button type="submit" disabled={isLoading}>
                {isLoading ? 'Saving...' : 'Save Account Settings'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Session & Multi-Workspace Memberships */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-brand-accent" />
                Active JWT Session
              </CardTitle>
              <CardDescription>
                Current token version and effective RBAC scope in{' '}
                <code className="font-mono text-xs">{session.claims.tenantSlug}</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-brand border border-border bg-muted/30 p-3">
                  <p className="text-muted-foreground">Token Version</p>
                  <p className="mt-1 font-mono text-base font-semibold">
                    v{session.claims.tokenVersion}
                  </p>
                </div>
                <div className="rounded-brand border border-border bg-muted/30 p-3">
                  <p className="text-muted-foreground">Active Role</p>
                  <p className="mt-1 text-base font-semibold">
                    {activeRole?.name || session.claims.roleName}
                  </p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Holding <strong className="text-foreground">{effectivePermissions.length}</strong>{' '}
                permissions. Rotating your session increments{' '}
                <code className="font-mono">tokenVersion</code> and invalidates older tokens.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoading}
                onClick={() => void handleRotateSessions()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rotate Session Token Version
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-brand-accent" />
                Workspace Memberships ({session.workspaces.length})
              </CardTitle>
              <CardDescription>
                Switch between isolated organizations linked to your email identity.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {session.workspaces.map((ws) => {
                const isCurrent = ws.tenantId === session.claims.tenantId;
                return (
                  <div
                    key={ws.tenantId}
                    className="flex items-center justify-between gap-3 rounded-brand border border-border p-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-brand text-xs font-bold text-white"
                        style={{ backgroundColor: ws.primaryColor }}
                      >
                        {ws.logoText}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{ws.tenantName}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {ws.tenantSlug} · {ws.roleName}
                        </p>
                      </div>
                    </div>
                    {isCurrent ? (
                      <Badge variant="brand">
                        <ShieldCheck className="h-3 w-3" />
                        Active
                      </Badge>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isLoading}
                        onClick={() => void switchTenant(ws.tenantId)}
                      >
                        Switch
                      </Button>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
