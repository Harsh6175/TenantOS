import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Lock, MailCheck, Shield } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getContrastForeground, hexToTint } from '@/lib/utils';
import { saasService } from '@/services/saasService';
import { InviteVerification } from '@/types/saas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';
  const { acceptInvitation, isLoading } = useAuth();
  const navigate = useNavigate();

  const [tokenInput, setTokenInput] = useState(initialToken);
  const [verification, setVerification] = useState<InviteVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [password, setPassword] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const verifyToken = async (tok: string) => {
    const trimmed = tok.trim();
    if (!trimmed) {
      setVerifyError('Enter an invitation token to verify.');
      return;
    }
    setVerifying(true);
    setVerifyError(null);
    try {
      const info = await saasService.verifyInvitationToken(trimmed);
      setVerification(info);
    } catch (err) {
      setVerification(null);
      setVerifyError(err instanceof Error ? err.message : 'Invalid invitation token');
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (initialToken) {
      void verifyToken(initialToken);
    }
  }, [initialToken]);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verification) return;
    setSubmitError(null);
    try {
      await acceptInvitation({
        token: tokenInput.trim(),
        name: name.trim() || verification.email.split('@')[0],
        password,
        title: title.trim() || undefined,
      });
      navigate('/app', { replace: true });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to accept invitation');
    }
  };

  const branding = verification?.tenant.branding;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <Link to="/" className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <div className="flex h-7 w-7 items-center justify-center rounded bg-slate-950 text-[11px] font-bold text-white">
            TO
          </div>
          TenantOS
        </Link>
        <Link
          to="/login"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign in
        </Link>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          {branding ? (
            <div className="mb-3 flex items-center justify-between rounded-brand border border-border bg-muted/30 p-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-brand text-xs font-bold"
                  style={{
                    backgroundColor: branding.primaryColor,
                    color: getContrastForeground(branding.primaryColor),
                  }}
                >
                  {branding.logoText}
                </div>
                <div>
                  <p className="text-sm font-semibold">{branding.companyName}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {branding.customDomain}
                  </p>
                </div>
              </div>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: hexToTint(branding.accentColor, 0.14),
                  color: branding.accentColor,
                }}
              >
                {verification.roleName}
              </span>
            </div>
          ) : (
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-brand bg-muted text-foreground">
              <MailCheck className="h-5 w-5" />
            </div>
          )}

          <CardTitle className="text-xl">
            {verification
              ? `Join ${verification.tenant.tenantName}`
              : 'Accept Workspace Invitation'}
          </CardTitle>
          <CardDescription>
            {verification
              ? `Invited by ${verification.invitedByEmail} as ${verification.roleName}.`
              : 'Paste your expiring invitation token to verify your workspace membership.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {!verification ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="invite-token">Invitation Token</Label>
                <Input
                  id="invite-token"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="tos_inv_..."
                  className="font-mono text-xs"
                />
              </div>

              {verifyError && (
                <div
                  role="alert"
                  className="rounded-brand border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {verifyError}
                </div>
              )}

              <Button
                type="button"
                className="w-full"
                disabled={verifying}
                onClick={() => void verifyToken(tokenInput)}
              >
                <KeyRound className="h-4 w-4" />
                {verifying ? 'Verifying Token...' : 'Verify Invitation Token'}
              </Button>

              <div className="rounded-brand border border-dashed border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Demo Invite Token</p>
                <p className="mt-1">
                  Test with seeded Acme Cloud invite:{' '}
                  <button
                    type="button"
                    className="font-mono text-brand-accent hover:underline"
                    onClick={() => {
                      const demoTok = 'tos_inv_demo_acme_devon_84f1e92a';
                      setTokenInput(demoTok);
                      void verifyToken(demoTok);
                    }}
                  >
                    tos_inv_demo_acme_devon_84f1e92a
                  </button>
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAccept} className="space-y-4">
              <div className="flex items-center justify-between rounded-brand border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                <span className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Verified for {verification.email}
                </span>
                <Badge variant="outline" className="bg-white text-[10px]">
                  Expires {new Date(verification.expiresAt).toLocaleDateString()}
                </Badge>
              </div>

              {!verification.existingUser && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="accept-name">Full Name</Label>
                    <Input
                      id="accept-name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Devon Brooks"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="accept-title">Job Title (Optional)</Label>
                    <Input
                      id="accept-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Site Reliability Engineer"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="accept-password">
                  {verification.existingUser
                    ? 'Confirm Your Account Password'
                    : 'Create Password (min 8 characters)'}
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="accept-password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-brand border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {submitError}
                </div>
              )}

              <Button
                type="submit"
                className="w-full"
                disabled={isLoading}
                style={
                  branding
                    ? {
                        backgroundColor: branding.accentColor,
                        color: getContrastForeground(branding.accentColor),
                      }
                    : undefined
                }
              >
                <Shield className="h-4 w-4" />
                {isLoading ? 'Activating Membership...' : 'Accept Invitation & Enter Workspace'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
