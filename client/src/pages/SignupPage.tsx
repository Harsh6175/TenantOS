import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, Globe, Lock, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getContrastForeground } from '@/lib/utils';
import { PlanTier } from '@/types/saas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const PLAN_OPTIONS: Array<{ id: PlanTier; label: string; detail: string }> = [
  { id: 'starter', label: 'Starter · $99/mo', detail: '10 seats · 50k API calls/mo' },
  { id: 'growth', label: 'Growth · $390/mo', detail: '25 seats · 100k API calls/mo' },
  { id: 'enterprise', label: 'Enterprise · $1,290/mo', detail: '50 seats · 250k API calls/mo' },
];

const COLOR_PRESETS = [
  { name: 'Slate Cobalt', primary: '#0F172A', accent: '#0284C7' },
  { name: 'Forest Emerald', primary: '#064E3B', accent: '#059669' },
  { name: 'Carbon Amber', primary: '#18181B', accent: '#D97706' },
  { name: 'Oceanic Teal', primary: '#134E4A', accent: '#0D9488' },
];

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function SignupPage() {
  const [searchParams] = useSearchParams();
  const initialPlan = (searchParams.get('plan') as PlanTier) || 'growth';
  const validPlan: PlanTier = ['starter', 'growth', 'enterprise'].includes(initialPlan)
    ? initialPlan
    : 'growth';

  const { registerWorkspace, isLoading } = useAuth();
  const navigate = useNavigate();

  const [companyName, setCompanyName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [plan, setPlan] = useState<PlanTier>(validPlan);
  const [region, setRegion] = useState('us-east-1');
  const [primaryColor, setPrimaryColor] = useState('#0F172A');
  const [accentColor, setAccentColor] = useState('#0284C7');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const monogram = useMemo(() => {
    const letters = companyName
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    return letters || 'TO';
  }, [companyName]);

  const handleCompanyChange = (val: string) => {
    setCompanyName(val);
    if (!slugEdited) {
      setSlug(toSlug(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await registerWorkspace({
        companyName,
        slug: slug || toSlug(companyName),
        plan,
        region,
        primaryColor,
        accentColor,
        adminName,
        adminEmail,
        password,
      });
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision workspace');
    }
  };

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-12">
      {/* Left Provisioning Summary */}
      <div className="flex flex-col justify-between bg-slate-950 px-8 py-10 text-slate-100 lg:col-span-5 lg:px-12">
        <div>
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-sky-600 text-sm font-bold text-white">
                TO
              </div>
              <div>
                <p className="text-base font-semibold tracking-tight">TenantOS</p>
                <p className="text-[11px] text-slate-400">Workspace Provisioning</p>
              </div>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Website
            </Link>
          </div>

          <div className="mt-10 space-y-4">
            <Badge className="border-slate-800 bg-slate-900 text-sky-400">
              Isolated Tenant Partition
            </Badge>
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Provision a dedicated B2B workspace in seconds.
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Creating a workspace seeds your isolated <code className="font-mono text-slate-200">tenantId</code>,
              system RBAC roles (<code className="font-mono text-slate-200">Admin</code>,{' '}
              <code className="font-mono text-slate-200">Manager</code>,{' '}
              <code className="font-mono text-slate-200">Viewer</code>), and white-label CSS tokens.
            </p>
          </div>

          {/* Live Branded Card Preview */}
          <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900 p-5">
            <p className="mb-3 font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Live Workspace Preview
            </p>
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm font-bold"
                style={{
                  backgroundColor: primaryColor,
                  color: getContrastForeground(primaryColor),
                }}
              >
                {monogram}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {companyName.trim() || 'Your Organization'}
                </p>
                <p className="flex items-center gap-1 truncate font-mono text-xs text-slate-400">
                  <Globe className="h-3 w-3 shrink-0" />
                  portal.{slug || 'your-slug'}.example
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3 text-xs text-slate-300">
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: accentColor,
                  color: getContrastForeground(accentColor),
                }}
              >
                {plan.toUpperCase()}
              </span>
              <span className="font-mono text-[11px] text-slate-400">{region}</span>
            </div>
          </div>

          <div className="mt-8 space-y-2.5 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Automatic Admin role assignment & signed JWT session</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Ready to invite teammates, issue API keys & customize branding</span>
            </div>
          </div>
        </div>

        <p className="mt-8 font-mono text-[11px] text-slate-500">
          Already have a workspace?{' '}
          <Link to="/login" className="text-sky-400 hover:underline">
            Sign in here
          </Link>
        </p>
      </div>

      {/* Right Provisioning Form */}
      <div className="flex items-center justify-center px-6 py-10 lg:col-span-7 lg:px-12">
        <div className="w-full max-w-lg">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Create your TenantOS workspace</CardTitle>
              <CardDescription>
                Configure your organization partition, plan tier, and initial Admin account.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="company-name">Organization Name</Label>
                    <Input
                      id="company-name"
                      required
                      value={companyName}
                      onChange={(e) => handleCompanyChange(e.target.value)}
                      placeholder="Helios Robotics"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="workspace-slug">Workspace Slug</Label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="workspace-slug"
                        required
                        value={slug}
                        onChange={(e) => {
                          setSlugEdited(true);
                          setSlug(toSlug(e.target.value));
                        }}
                        placeholder="helios-robotics"
                        className="pl-9 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Subscription Plan</Label>
                    <Select value={plan} onValueChange={(v) => setPlan(v as PlanTier)}>
                      <SelectTrigger aria-label="Select subscription plan">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PLAN_OPTIONS.map((opt) => (
                          <SelectItem key={opt.id} value={opt.id}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground">
                      {PLAN_OPTIONS.find((p) => p.id === plan)?.detail}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Data Region</Label>
                    <Select value={region} onValueChange={setRegion}>
                      <SelectTrigger aria-label="Select data region">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="us-east-1">us-east-1 (Virginia)</SelectItem>
                        <SelectItem value="us-west-2">us-west-2 (Oregon)</SelectItem>
                        <SelectItem value="eu-central-1">eu-central-1 (Frankfurt)</SelectItem>
                        <SelectItem value="ap-south-1">ap-south-1 (Mumbai)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Brand Palette Preset</Label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {COLOR_PRESETS.map((preset) => {
                      const selected =
                        primaryColor === preset.primary && accentColor === preset.accent;
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            setPrimaryColor(preset.primary);
                            setAccentColor(preset.accent);
                          }}
                          className={`flex items-center gap-2 rounded-brand border px-2.5 py-2 text-left text-xs transition-colors ${
                            selected
                              ? 'border-brand-accent bg-brand-tint font-medium'
                              : 'border-border bg-card hover:bg-muted/50'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full"
                            style={{
                              background: `linear-gradient(135deg, ${preset.primary} 50%, ${preset.accent} 50%)`,
                            }}
                          />
                          <span className="truncate">{preset.name.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-name">Admin Full Name</Label>
                    <Input
                      id="admin-name"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="Jordan Vance"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="admin-email">Work Email</Label>
                    <Input
                      id="admin-email"
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="jordan@helios.io"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="admin-password">Password (min 8 characters)</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="admin-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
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
                  <Sparkles className="h-4 w-4" />
                  {isLoading ? 'Provisioning Tenant...' : 'Provision Workspace & Enter Console'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
                <Link to="/login" className="hover:text-foreground hover:underline">
                  Sign in to existing workspace
                </Link>
                <Link to="/accept-invite" className="hover:text-foreground hover:underline">
                  Have an invite token?
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
