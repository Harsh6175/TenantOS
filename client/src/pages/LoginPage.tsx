import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

const DEMO_PERSONAS = [
  {
    label: 'Maya Lin · Multi-Tenant Lead',
    email: 'maya@acme.io',
    password: 'Password123!',
    workspace: 'acme-cloud',
    badge: 'Admin @ Acme · Manager @ Northstar · Viewer @ Meridian',
  },
  {
    label: 'Liam O’Connor · Operations',
    email: 'liam@acme.io',
    password: 'Password123!',
    workspace: 'acme-cloud',
    badge: 'Manager @ Acme Cloud',
  },
  {
    label: 'Noah Patel · Compliance',
    email: 'noah@acme.io',
    password: 'Password123!',
    workspace: 'acme-cloud',
    badge: 'Viewer @ Acme Cloud (Read-Only)',
  },
];

export function LoginPage() {
  const { login, isLoading } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('maya@acme.io');
  const [password, setPassword] = useState('Password123!');
  const [workspaceSlug, setWorkspaceSlug] = useState('acme-cloud');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await login(email, password, workspaceSlug);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const handleQuickPersona = async (persona: (typeof DEMO_PERSONAS)[number]) => {
    setEmail(persona.email);
    setPassword(persona.password);
    setWorkspaceSlug(persona.workspace);
    setError(null);
    try {
      await login(persona.email, persona.password, persona.workspace);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-12">
      {/* Left Architectural Panel */}
      <div className="flex flex-col justify-between bg-slate-950 px-8 py-10 text-slate-100 lg:col-span-5 lg:px-12">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-sky-600 text-sm font-bold text-white">
              TO
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight">TenantOS</p>
              <p className="text-[11px] text-slate-400">Multi-Tenant B2B SaaS Control Plane</p>
            </div>
          </div>

          <div className="mt-12 space-y-4">
            <Badge className="border-slate-800 bg-slate-900 text-sky-400">
              MERN · Logical Tenant Isolation · Granular RBAC
            </Badge>
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Isolated workspaces, dynamic white-labeling, and verifiable RBAC.
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Sign in with a tenant slug to receive a tenant-scoped JWT carrying{' '}
              <code className="font-mono text-xs text-slate-200">tenantId</code>,{' '}
              <code className="font-mono text-xs text-slate-200">roleId</code>, and{' '}
              <code className="font-mono text-xs text-slate-200">tokenVersion</code>.
            </p>
          </div>

          <div className="mt-10 space-y-3 border-t border-slate-800/80 pt-8 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                <strong className="text-white">Strict tenantId partitioning:</strong> Mongoose
                pre-hooks block queries missing verified tenant scope.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                <strong className="text-white">Runtime White-Labeling:</strong> Per-tenant colors,
                custom domains, and border radii applied via CSS variables.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                <strong className="text-white">20 Granular Permissions:</strong> System & custom
                roles enforced on routes, sidebar nav, and API endpoints.
              </span>
            </div>
          </div>
        </div>

        <p className="mt-8 font-mono text-[11px] text-slate-500">
          TenantOS Reference Architecture · Ready for Express + MongoDB integration
        </p>
      </div>

      {/* Right Sign-In & Demo Persona Selector */}
      <div className="flex items-center justify-center px-6 py-10 lg:col-span-7 lg:px-12">
        <div className="w-full max-w-md space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Sign in to your workspace</CardTitle>
              <CardDescription>
                Authenticate into a specific tenant slug or enter your default organization.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="workspace">Workspace Slug (Tenant)</Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="workspace"
                      value={workspaceSlug}
                      onChange={(e) => setWorkspaceSlug(e.target.value)}
                      placeholder="acme-cloud, northstar, or meridian"
                      className="pl-9 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email">Work Email</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.io"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-brand border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                  >
                    {error}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={isLoading}>
                  <KeyRound className="h-4 w-4" />
                  {isLoading ? 'Issuing Tenant JWT...' : 'Sign In & Enter Workspace'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* One-Click Demo Personas */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-brand-accent" />
                Quick Demo Personas (Password: <code className="font-mono">Password123!</code>)
              </p>
            </div>
            <div className="grid gap-2">
              {DEMO_PERSONAS.map((p) => (
                <button
                  key={p.email}
                  type="button"
                  onClick={() => void handleQuickPersona(p)}
                  className="interactive-card flex w-full items-center justify-between rounded-brand border border-border bg-card px-3.5 py-2.5 text-left hover:border-brand-accent/50"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground">{p.label}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{p.badge}</p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
