import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  Globe,
  KeyRound,
  Layers,
  Menu,
  Palette,
  Server,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { PERMISSION_CATALOG } from '@/lib/permissions';
import { getContrastForeground, hexToTint } from '@/lib/utils';
import { Permission, RadiusPreset } from '@/types/saas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';

interface DemoTenantPreview {
  id: string;
  slug: string;
  name: string;
  domain: string;
  logoText: string;
  plan: string;
  region: string;
  primary: string;
  accent: string;
  roleName: string;
  tokenVersion: number;
  apiUsed: string;
  apiQuota: string;
  quotaPct: number;
  seats: string;
  latency: string;
  bars: number[];
}

const HERO_TENANTS: DemoTenantPreview[] = [
  {
    id: 'ten_acme',
    slug: 'acme-cloud',
    name: 'Acme Cloud',
    domain: 'portal.acmecloud.io',
    logoText: 'AC',
    plan: 'ENTERPRISE',
    region: 'us-east-1',
    primary: '#0F172A',
    accent: '#0284C7',
    roleName: 'Admin',
    tokenVersion: 4,
    apiUsed: '184,220',
    apiQuota: '250,000',
    quotaPct: 74,
    seats: '4 / 50',
    latency: '41 ms',
    bars: [68, 78, 89, 84, 96, 56, 54],
  },
  {
    id: 'ten_northstar',
    slug: 'northstar',
    name: 'Northstar Freight OS',
    domain: 'console.northstar.example',
    logoText: 'NS',
    plan: 'GROWTH',
    region: 'eu-central-1',
    primary: '#064E3B',
    accent: '#059669',
    roleName: 'Manager',
    tokenVersion: 2,
    apiUsed: '62,480',
    apiQuota: '100,000',
    quotaPct: 62,
    seats: '3 / 25',
    latency: '54 ms',
    bars: [70, 82, 89, 86, 100, 60, 58],
  },
  {
    id: 'ten_meridian',
    slug: 'meridian',
    name: 'Meridian Portal',
    domain: 'app.meridianbio.example',
    logoText: 'MB',
    plan: 'STARTER',
    region: 'us-west-2',
    primary: '#18181B',
    accent: '#D97706',
    roleName: 'Viewer',
    tokenVersion: 1,
    apiUsed: '14,350',
    apiQuota: '50,000',
    quotaPct: 29,
    seats: '2 / 10',
    latency: '63 ms',
    bars: [69, 79, 92, 87, 100, 57, 55],
  },
];

const PRICING_TIERS = [
  {
    id: 'starter',
    name: 'Starter',
    price: '$99',
    summary: 'Core tenant isolation, system RBAC roles, and 50k monthly API requests.',
    seats: 'Up to 10 workspace seats',
    quota: '50,000 monthly API requests',
    features: [
      'Logical tenantId partitioning',
      'System Admin, Manager & Viewer roles',
      'Scoped SHA-256 API keys',
      '7-day expiring invite tokens',
    ],
  },
  {
    id: 'growth',
    name: 'Growth',
    price: '$390',
    summary: 'Custom RBAC builder, runtime white-labeling, and 100k monthly API requests.',
    seats: 'Up to 25 workspace seats',
    quota: '100,000 monthly API requests',
    highlighted: true,
    features: [
      'Everything in Starter',
      'Custom tenant-scoped RBAC roles',
      'Custom domain & CSS variable theming',
      'Multi-workspace user switching',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: '$1,290',
    summary: 'Dedicated SLA telemetry, full audit exports, and 250k monthly API requests.',
    seats: 'Up to 50 workspace seats',
    quota: '250,000 monthly API requests',
    features: [
      'Everything in Growth',
      'Cross-tenant IDOR isolation inspector',
      'JSON & CSV audit ledger exports',
      '99.98% SLA & priority region routing',
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: 'How does TenantOS prevent cross-tenant data leaks (IDOR)?',
    a: 'Every tenant-owned Mongoose schema attaches tenantIsolationPlugin, which rejects any find, update, or delete query missing a tenantId filter. Express middleware derives req.tenantId strictly from the verified JWT and blocks mismatched X-Tenant-ID headers with HTTP 403.',
  },
  {
    q: 'How are stale JWTs invalidated when a user role changes?',
    a: 'Each Membership stores an integer tokenVersion embedded inside the signed JWT. Reassigning a role, suspending a member, or rotating sessions increments tokenVersion so older tokens fail authentication immediately.',
  },
  {
    q: 'Does white-labeling require rebuilding CSS bundles?',
    a: 'No. TenantContext sanitizes each tenant’s primary color, accent color, surface theme, and corner radius, then injects CSS Custom Properties onto document.documentElement at runtime.',
  },
  {
    q: 'Can I run TenantOS with a live Express API or standalone in the browser?',
    a: 'Yes. When VITE_API_URL is configured, saasService routes every request to the Express backend with JWT and X-Tenant-ID headers. Without it, the app runs against a persistent localStorage multi-tenant store.',
  },
];

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [heroTenantIdx, setHeroTenantIdx] = useState(0);
  const [tourTab, setTourTab] = useState<'overview' | 'rbac' | 'branding' | 'users'>('overview');

  // Interactive RBAC preview state
  const [previewPerms, setPreviewPerms] = useState<Permission[]>([
    'dashboard:view',
    'users:read',
    'users:invite',
    'branding:read',
    'branding:write',
    'billing:read',
  ]);

  // Interactive White-Label preview state
  const [brandPrimary, setBrandPrimary] = useState('#0F172A');
  const [brandAccent, setBrandAccent] = useState('#0284C7');
  const [brandRadius, setBrandRadius] = useState<RadiusPreset>('soft');

  // Interactive IDOR probe state
  const [probeTarget, setProbeTarget] = useState<'ten_acme' | 'ten_northstar'>('ten_northstar');
  const [probeResult, setProbeResult] = useState<{
    status: number;
    blocked: boolean;
    message: string;
  }>({
    status: 403,
    blocked: true,
    message:
      'HTTP 403 Forbidden — X-Tenant-ID "ten_northstar" does not match signed JWT claim tenantId "ten_acme".',
  });

  const activeHero = HERO_TENANTS[heroTenantIdx];
  const previewRadiusPx =
    brandRadius === 'sharp' ? '4px' : brandRadius === 'round' ? '14px' : '8px';

  const togglePreviewPerm = (perm: Permission) => {
    setPreviewPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const runLandingProbe = (target: 'ten_acme' | 'ten_northstar') => {
    setProbeTarget(target);
    if (target === 'ten_acme') {
      setProbeResult({
        status: 200,
        blocked: false,
        message:
          'HTTP 200 OK — Query scoped to verified JWT tenantId "ten_acme". Returned 4 members and 2 API keys.',
      });
    } else {
      setProbeResult({
        status: 403,
        blocked: true,
        message:
          'HTTP 403 Forbidden — X-Tenant-ID "ten_northstar" does not match signed JWT claim tenantId "ten_acme".',
      });
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Sticky Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-950 text-xs font-bold text-white">
              TO
            </div>
            <span className="text-base font-semibold tracking-tight text-foreground">
              TenantOS
            </span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
            <a href="#platform" className="transition-colors hover:text-foreground">
              Platform
            </a>
            <a href="#isolation" className="transition-colors hover:text-foreground">
              Isolation
            </a>
            <a href="#rbac" className="transition-colors hover:text-foreground">
              RBAC & Branding
            </a>
            <a href="#pricing" className="transition-colors hover:text-foreground">
              Pricing
            </a>
            <a href="#faq" className="transition-colors hover:text-foreground">
              FAQ
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            {isAuthenticated ? (
              <Button size="sm" asChild>
                <Link to="/app">
                  Open Console
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button size="sm" asChild>
                  <Link to="/signup">
                    Create Workspace
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((v) => !v)}
          >
            {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>

        {mobileNavOpen && (
          <div className="border-t border-border bg-card px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-3 text-sm font-medium">
              <a
                href="#platform"
                onClick={() => setMobileNavOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                Platform
              </a>
              <a
                href="#isolation"
                onClick={() => setMobileNavOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                Isolation
              </a>
              <a
                href="#rbac"
                onClick={() => setMobileNavOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                RBAC & Branding
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileNavOpen(false)}
                className="py-1 text-muted-foreground hover:text-foreground"
              >
                Pricing
              </a>
              <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
                {isAuthenticated ? (
                  <Button asChild>
                    <Link to="/app">Open Console</Link>
                  </Button>
                ) : (
                  <>
                    <Button variant="outline" asChild>
                      <Link to="/login">Sign in</Link>
                    </Button>
                    <Button asChild>
                      <Link to="/signup">Create Workspace</Link>
                    </Button>
                  </>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="border-b border-border bg-card">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-6">
                <Badge variant="outline" className="gap-1.5 px-3 py-1 font-mono text-xs">
                  <ShieldCheck className="h-3.5 w-3.5 text-sky-600" />
                  MERN Multi-Tenant Control Plane
                </Badge>

                <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:leading-[1.08]">
                  Multi-tenant B2B control plane for isolated SaaS teams.
                </h1>

                <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                  Enforce strict <code className="font-mono text-sm text-foreground">tenantId</code>{' '}
                  partitioning, 20 granular <code className="font-mono text-sm text-foreground">resource:action</code>{' '}
                  permissions, SHA-256 API keys, and runtime CSS white-labeling from one codebase.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <Button size="lg" asChild>
                    <Link to={isAuthenticated ? '/app' : '/signup'}>
                      {isAuthenticated ? 'Open Console' : 'Create Workspace'}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button variant="outline" size="lg" asChild>
                    <Link to="/login">Launch Live Demo</Link>
                  </Button>
                </div>

                <dl className="grid grid-cols-3 gap-4 border-t border-border pt-6">
                  <div>
                    <dt className="text-xs text-muted-foreground">RBAC Scopes</dt>
                    <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
                      20 actions
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Session TTL</dt>
                    <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
                      15m JWT
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Demo Tenants</dt>
                    <dd className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
                      3 isolated
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Interactive Live Tenant Switcher Preview */}
              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-xl border border-border bg-background shadow-lg">
                  {/* Tenant Switcher Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {HERO_TENANTS.map((t, idx) => {
                        const active = idx === heroTenantIdx;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setHeroTenantIdx(idx)}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-slate-950 text-white'
                                : 'bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: t.accent }}
                            />
                            {t.name.split(' ')[0]}
                          </button>
                        );
                      })}
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      JWT v{activeHero.tokenVersion} · {activeHero.roleName}
                    </span>
                  </div>

                  {/* Branded Workspace Frame */}
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-xs font-bold"
                          style={{
                            backgroundColor: activeHero.primary,
                            color: getContrastForeground(activeHero.primary),
                          }}
                        >
                          {activeHero.logoText}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {activeHero.name}
                          </p>
                          <p className="flex items-center gap-1 truncate font-mono text-[11px] text-muted-foreground">
                            <Globe className="h-3 w-3 shrink-0" />
                            {activeHero.domain}
                          </p>
                        </div>
                      </div>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: hexToTint(activeHero.accent, 0.14),
                          color: activeHero.accent,
                        }}
                      >
                        {activeHero.plan}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-lg border border-border bg-card p-3">
                        <p className="text-[11px] text-muted-foreground">API Usage</p>
                        <p className="mt-1 text-base font-semibold tabular-nums">
                          {activeHero.apiUsed}
                        </p>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${activeHero.quotaPct}%`,
                              backgroundColor: activeHero.accent,
                            }}
                          />
                        </div>
                      </div>
                      <div className="rounded-lg border border-border bg-card p-3">
                        <p className="text-[11px] text-muted-foreground">Active Seats</p>
                        <p className="mt-1 text-base font-semibold tabular-nums">
                          {activeHero.seats}
                        </p>
                        <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">
                          {activeHero.region}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-card p-3">
                        <p className="text-[11px] text-muted-foreground">P95 Latency</p>
                        <p className="mt-1 text-base font-semibold tabular-nums">
                          {activeHero.latency}
                        </p>
                        <p className="mt-1.5 font-mono text-[10px] text-emerald-700">
                          99.9% SLA
                        </p>
                      </div>
                    </div>

                    {/* Mini Traffic Bars + JWT Claim Strip */}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-border bg-card p-3">
                        <div className="mb-2 flex items-center justify-between text-[11px]">
                          <span className="font-medium text-foreground">7-Day Gateway Traffic</span>
                          <span className="font-mono text-muted-foreground">
                            {activeHero.slug}
                          </span>
                        </div>
                        <div className="flex h-16 items-end gap-1.5">
                          {activeHero.bars.map((h, i) => (
                            <div
                              key={i}
                              className="flex-1 rounded-t-sm transition-all duration-300"
                              style={{
                                height: `${h}%`,
                                backgroundColor: activeHero.accent,
                                opacity: 0.75 + (i % 3) * 0.08,
                              }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                        <p className="text-slate-400">// Verified JWT Claims</p>
                        <p>tenantId: &quot;{activeHero.id}&quot;</p>
                        <p>roleName: &quot;{activeHero.roleName}&quot;</p>
                        <p>tokenVersion: {activeHero.tokenVersion}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Platform Tour */}
        <section id="platform" className="border-b border-border py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <h2 className="text-3xl font-semibold tracking-tight text-foreground">
                  Six workspace modules wired to one permission catalog.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Inspect how TenantOS coordinates telemetry, member invitations, custom RBAC
                  matrices, and white-label theming inside each tenant partition.
                </p>
              </div>

              <div className="inline-flex flex-wrap rounded-lg border border-border bg-card p-1">
                {(
                  [
                    { id: 'overview', label: 'Overview', Icon: Activity },
                    { id: 'users', label: 'Users & Invites', Icon: Users },
                    { id: 'rbac', label: 'RBAC Matrix', Icon: ShieldCheck },
                    { id: 'branding', label: 'White-Labeling', Icon: Palette },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTourTab(id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      tourTab === id
                        ? 'bg-slate-950 text-white'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <Card className="mt-8 overflow-hidden">
              {tourTab === 'overview' && (
                <div className="grid gap-6 p-6 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-5">
                    <Badge variant="brand">Tenant Telemetry</Badge>
                    <h3 className="text-xl font-semibold">
                      Isolated KPIs, quota meters, and JSON exports
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Every workspace tracks monthly API consumption against plan limits, active
                      seats, P95 latency, and recent audit events without leaking metrics across
                      organizations.
                    </p>
                    <ul className="space-y-2 text-sm text-foreground">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Rolling 7-day request and error breakdown
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        One-click JSON telemetry export gated by <code className="font-mono text-xs">dashboard:export</code>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Live traffic simulation and quota enforcement
                      </li>
                    </ul>
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/login">Open Overview Demo</Link>
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
                    <div className="rounded-lg border border-border bg-muted/30 p-4">
                      <p className="text-xs text-muted-foreground">Monthly API Calls</p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums">184,220</p>
                      <p className="mt-1 text-xs text-muted-foreground">74% of 250,000 quota</p>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/30 p-4">
                      <p className="text-xs text-muted-foreground">Active Seats</p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums">4 / 50</p>
                      <p className="mt-1 text-xs text-muted-foreground">1 pending invitation</p>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/30 p-4 sm:col-span-2">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-medium">Recent Tenant Audit Events</span>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          ten_acme
                        </Badge>
                      </div>
                      <div className="space-y-2 font-mono text-xs">
                        <div className="flex items-center justify-between rounded border border-border bg-card px-3 py-2">
                          <span>roles:create · Role(Billing Auditor)</span>
                          <Badge variant="success">allowed</Badge>
                        </div>
                        <div className="flex items-center justify-between rounded border border-border bg-card px-3 py-2">
                          <span>billing:manage · Plan(enterprise)</span>
                          <Badge variant="destructive">denied</Badge>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {tourTab === 'users' && (
                <div className="grid gap-6 p-6 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-5">
                    <Badge variant="brand">Directory & Invitations</Badge>
                    <h3 className="text-xl font-semibold">
                      Expiring SHA-256 invite links and instant token revocation
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Invite teammates with a 7-day expiring token, filter members by role or
                      status, edit profiles, and rotate <code className="font-mono text-xs">tokenVersion</code>{' '}
                      whenever a role changes or a seat is suspended.
                    </p>
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/accept-invite?token=tos_inv_demo_acme_devon_84f1e92a">
                        Try Invite Acceptance Flow
                      </Link>
                    </Button>
                  </div>
                  <div className="space-y-2.5 lg:col-span-7">
                    {[
                      {
                        name: 'Maya Lin',
                        email: 'maya@acme.io',
                        role: 'Admin',
                        status: 'Active',
                        ver: 'v4',
                      },
                      {
                        name: 'Liam O’Connor',
                        email: 'liam@acme.io',
                        role: 'Manager',
                        status: 'Active',
                        ver: 'v2',
                      },
                      {
                        name: 'Devon Brooks',
                        email: 'devon.sre@acme.io',
                        role: 'Manager',
                        status: 'Pending',
                        ver: 'v1',
                      },
                    ].map((row) => (
                      <div
                        key={row.email}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-medium">{row.name}</p>
                          <p className="text-xs text-muted-foreground">{row.email}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{row.role}</Badge>
                          <Badge variant={row.status === 'Active' ? 'success' : 'warning'}>
                            {row.status}
                          </Badge>
                          <span className="font-mono text-xs text-muted-foreground">{row.ver}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tourTab === 'rbac' && (
                <div className="grid gap-6 p-6 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-5">
                    <Badge variant="brand">Interactive RBAC Preview</Badge>
                    <h3 className="text-xl font-semibold">
                      Toggle permissions to see route & action guards update
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Sidebar navigation, React route guards, and Express{' '}
                      <code className="font-mono text-xs">authorize()</code> middleware evaluate the
                      same <code className="font-mono text-xs">resource:action</code> strings.
                    </p>
                    <div className="rounded-lg border border-border bg-muted/30 p-3.5">
                      <p className="mb-2 text-xs font-medium text-muted-foreground">
                        Simulated Sidebar Access ({previewPerms.length} scopes)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['Overview', 'dashboard:view'],
                            ['Users', 'users:read'],
                            ['Invite Modal', 'users:invite'],
                            ['Branding', 'branding:write'],
                            ['Billing', 'billing:read'],
                            ['Audit Logs', 'audit:read'],
                          ] as Array<[string, Permission]>
                        ).map(([label, perm]) => {
                          const allowed = previewPerms.includes(perm);
                          return (
                            <Badge key={perm} variant={allowed ? 'success' : 'outline'}>
                              {allowed ? '✓' : '✕'} {label}
                            </Badge>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="divide-y divide-border rounded-lg border border-border lg:col-span-7">
                    {PERMISSION_CATALOG.slice(0, 6).map((item) => {
                      const enabled = previewPerms.includes(item.key);
                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-4 px-4 py-3"
                        >
                          <div>
                            <p className="text-sm font-medium">{item.label}</p>
                            <code className="font-mono text-[11px] text-muted-foreground">
                              {item.key}
                            </code>
                          </div>
                          <Switch
                            aria-label={`Toggle ${item.key}`}
                            checked={enabled}
                            onCheckedChange={() => togglePreviewPerm(item.key)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {tourTab === 'branding' && (
                <div className="grid gap-6 p-6 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-5">
                    <Badge variant="brand">Runtime White-Labeling</Badge>
                    <h3 className="text-xl font-semibold">
                      Re-skin portals per tenant with CSS Custom Properties
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Pick a palette and corner radius below to preview how TenantOS computes
                      accessible contrast foregrounds and updates every component live.
                    </p>
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">Palette Presets</p>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { name: 'Slate Cobalt', p: '#0F172A', a: '#0284C7' },
                          { name: 'Forest Emerald', p: '#064E3B', a: '#059669' },
                          { name: 'Carbon Amber', p: '#18181B', a: '#D97706' },
                          { name: 'Oceanic Teal', p: '#134E4A', a: '#0D9488' },
                        ].map((preset) => (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => {
                              setBrandPrimary(preset.p);
                              setBrandAccent(preset.a);
                            }}
                            className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-muted"
                          >
                            <span
                              className="h-3.5 w-3.5 rounded-full"
                              style={{
                                background: `linear-gradient(135deg, ${preset.p} 50%, ${preset.a} 50%)`,
                              }}
                            />
                            {preset.name}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {(['sharp', 'soft', 'round'] as RadiusPreset[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setBrandRadius(r)}
                          className={`rounded-md border px-3 py-1.5 text-xs font-medium capitalize ${
                            brandRadius === r
                              ? 'border-slate-950 bg-slate-950 text-white'
                              : 'border-border bg-card text-muted-foreground'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="lg:col-span-7">
                    <div
                      className="border border-border bg-muted/30 p-6"
                      style={{ borderRadius: previewRadiusPx }}
                    >
                      <div className="flex items-center justify-between border-b border-border pb-4">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-10 w-10 items-center justify-center text-xs font-bold"
                            style={{
                              backgroundColor: brandPrimary,
                              color: getContrastForeground(brandPrimary),
                              borderRadius: previewRadiusPx,
                            }}
                          >
                            AC
                          </div>
                          <div>
                            <p className="text-sm font-semibold">Acme Cloud Portal</p>
                            <p className="font-mono text-xs text-muted-foreground">
                              https://portal.acmecloud.io
                            </p>
                          </div>
                        </div>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: hexToTint(brandAccent, 0.14),
                            color: brandAccent,
                          }}
                        >
                          SSO Active
                        </span>
                      </div>
                      <div className="mt-5 space-y-3">
                        <div
                          className="border border-border bg-card px-3.5 py-2.5 text-xs text-muted-foreground"
                          style={{ borderRadius: previewRadiusPx }}
                        >
                          maya@acme.io
                        </div>
                        <div
                          className="flex h-10 items-center justify-center text-xs font-semibold"
                          style={{
                            backgroundColor: brandAccent,
                            color: getContrastForeground(brandAccent),
                            borderRadius: previewRadiusPx,
                          }}
                        >
                          Continue to Acme Cloud
                        </div>
                      </div>
                      <pre className="mt-4 overflow-x-auto rounded border border-border bg-card p-3 font-mono text-[11px] text-muted-foreground">
                        {`--brand-primary: ${brandPrimary}; --brand-accent: ${brandAccent}; --brand-radius: ${previewRadiusPx};`}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </section>

        {/* Dark Architectural Band: Isolation & Live IDOR Probe */}
        <section id="isolation" className="bg-slate-950 py-16 text-slate-100 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-6">
                <Badge className="border-slate-800 bg-slate-900 text-sky-400">
                  Defense-in-Depth Isolation
                </Badge>
                <h2 className="text-3xl font-semibold tracking-tight text-white">
                  Every query is bound to a verified JWT tenant partition.
                </h2>
                <p className="text-sm leading-relaxed text-slate-400 sm:text-base">
                  TenantOS never trusts a <code className="font-mono text-slate-200">tenantId</code>{' '}
                  from request bodies or query strings. Four middleware and ORM layers enforce
                  isolation before any document leaves the database.
                </p>

                <div className="space-y-3 pt-2">
                  {[
                    {
                      step: '01',
                      name: 'authenticate.js',
                      desc: 'Verifies Bearer JWT signature and checks Membership.tokenVersion.',
                    },
                    {
                      step: '02',
                      name: 'tenantContext.js',
                      desc: 'Binds req.tenantId from JWT claims and rejects mismatched X-Tenant-ID headers.',
                    },
                    {
                      step: '03',
                      name: 'authorize(perm)',
                      desc: 'Evaluates granular resource:action scopes and logs denied attempts.',
                    },
                    {
                      step: '04',
                      name: 'tenantIsolationPlugin.js',
                      desc: 'Mongoose pre-hooks throw TenantIsolationError if tenantId is omitted.',
                    },
                  ].map((layer) => (
                    <div
                      key={layer.step}
                      className="flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-900/70 p-3.5"
                    >
                      <span className="font-mono text-xs font-semibold text-sky-400">
                        {layer.step}
                      </span>
                      <div>
                        <p className="font-mono text-xs font-semibold text-white">{layer.name}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{layer.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive IDOR Probe */}
              <div className="lg:col-span-6">
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-4">
                    <div className="flex items-center gap-2">
                      <Terminal className="h-4 w-4 text-sky-400" />
                      <span className="text-sm font-semibold text-white">
                        Interactive Cross-Tenant IDOR Probe
                      </span>
                    </div>
                    <Badge className="border-slate-700 bg-slate-800 font-mono text-[11px] text-slate-200">
                      Active JWT: ten_acme
                    </Badge>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-slate-400">
                    Simulate sending a request with a matching or spoofed{' '}
                    <code className="font-mono text-slate-200">X-Tenant-ID</code> header against
                    the isolation guard.
                  </p>

                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => runLandingProbe('ten_acme')}
                      className={`rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
                        probeTarget === 'ten_acme'
                          ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-200'
                          : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <p className="font-mono font-semibold">X-Tenant-ID: ten_acme</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">Matches active JWT claim</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => runLandingProbe('ten_northstar')}
                      className={`rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
                        probeTarget === 'ten_northstar'
                          ? 'border-red-500/60 bg-red-950/40 text-red-200'
                          : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <p className="font-mono font-semibold">X-Tenant-ID: ten_northstar</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">Spoofed foreign tenant</p>
                    </button>
                  </div>

                  <div
                    className={`mt-5 rounded-lg border p-4 font-mono text-xs leading-relaxed ${
                      probeResult.blocked
                        ? 'border-red-500/40 bg-red-950/30 text-red-200'
                        : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold">
                        {probeResult.blocked ? (
                          <>
                            <ShieldAlert className="h-4 w-4 text-red-400" />
                            DENIED · Cross-Tenant Read Blocked
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-4 w-4 text-emerald-400" />
                            ALLOWED · Partition Verified
                          </>
                        )}
                      </span>
                      <span className="rounded bg-black/30 px-2 py-0.5 text-[11px]">
                        {probeResult.status}
                      </span>
                    </div>
                    <p>{probeResult.message}</p>
                  </div>

                  <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-300">
{`// server/src/plugins/tenantIsolationPlugin.js
if (!filter.tenantId) {
  return next(new Error('[TenantIsolationError] missing tenantId filter'));
}`}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RBAC & API Key Architecture */}
        <section id="rbac" className="border-b border-border bg-card py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight text-foreground">
                Built for multi-workspace teams and scoped integrations.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                One user identity can hold distinct roles across multiple organizations while API
                keys stay hashed and scoped to a single tenant.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <Layers className="h-5 w-5 text-sky-600" />
                  <CardTitle className="mt-2">Multi-Workspace Memberships</CardTitle>
                  <CardDescription>
                    Maya Lin can act as Admin in Acme Cloud, Manager in Northstar, and Viewer in
                    Meridian—switching workspaces issues a fresh tenant-scoped JWT.
                  </CardDescription>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <KeyRound className="h-5 w-5 text-sky-600" />
                  <CardTitle className="mt-2">SHA-256 Scoped API Keys</CardTitle>
                  <CardDescription>
                    Raw secrets are displayed once at creation with a visible prefix like{' '}
                    <code className="font-mono text-xs">tos_live_ac_94f2</code> and stored only as
                    SHA-256 digests.
                  </CardDescription>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <Server className="h-5 w-5 text-sky-600" />
                  <CardTitle className="mt-2">Full Express + MongoDB API</CardTitle>
                  <CardDescription>
                    Complete REST endpoints for auth, workspace provisioning, invitations, RBAC,
                    branding, billing, and audit exports—plus zero-config local persistence.
                  </CardDescription>
                </CardHeader>
              </Card>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="border-b border-border py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight text-foreground">
                Predictable plans scaled by seats and monthly API quota.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Provision a new isolated workspace on any tier and switch plans anytime inside
                Billing & API Usage.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {PRICING_TIERS.map((tier) => (
                <Card
                  key={tier.id}
                  className={
                    tier.highlighted
                      ? 'border-sky-600 ring-1 ring-sky-600/25'
                      : ''
                  }
                >
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle>{tier.name}</CardTitle>
                      {tier.highlighted && <Badge variant="brand">Most Popular</Badge>}
                    </div>
                    <CardDescription>{tier.summary}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div>
                      <span className="text-3xl font-semibold tabular-nums">{tier.price}</span>
                      <span className="text-xs text-muted-foreground">/month</span>
                    </div>
                    <div className="space-y-1 border-y border-border py-3 text-xs font-medium text-foreground">
                      <p>{tier.seats}</p>
                      <p>{tier.quota}</p>
                    </div>
                    <ul className="space-y-2 text-xs text-muted-foreground">
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                    <Button
                      variant={tier.highlighted ? 'default' : 'outline'}
                      className="w-full"
                      asChild
                    >
                      <Link to={`/signup?plan=${tier.id}`}>
                        Start {tier.name} Workspace
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Technical FAQ */}
        <section id="faq" className="border-b border-border bg-card py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight text-foreground">
                Architecture & security questions
              </h2>
              <p className="mt-2 text-sm text-muted-foreground sm:text-base">
                How TenantOS handles isolation, session revocation, white-labeling, and deployment.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-2">
              {FAQ_ITEMS.map((item) => (
                <div
                  key={item.q}
                  className="rounded-lg border border-border bg-background p-5"
                >
                  <h3 className="text-base font-semibold text-foreground">{item.q}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start justify-between gap-6 rounded-xl border border-border bg-slate-950 p-8 text-slate-100 sm:flex-row sm:items-center sm:p-10">
              <div className="max-w-xl space-y-2">
                <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Provision an isolated workspace in 30 seconds.
                </h2>
                <p className="text-sm text-slate-400">
                  Create your own organization with custom branding and Admin RBAC, or explore the
                  three pre-seeded demo tenants immediately.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  className="bg-white text-slate-950 hover:bg-slate-100"
                  asChild
                >
                  <Link to="/signup">
                    Create Workspace
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-slate-700 bg-transparent text-white hover:bg-slate-900"
                  asChild
                >
                  <Link to="/login">Sign in to Demo</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-slate-950 text-[11px] font-bold text-white">
              TO
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">TenantOS</p>
              <p className="text-xs text-muted-foreground">
                Multi-Tenant B2B SaaS Control Plane (MERN)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
            <a href="#platform" className="hover:text-foreground">
              Platform
            </a>
            <a href="#isolation" className="hover:text-foreground">
              Isolation
            </a>
            <a href="#pricing" className="hover:text-foreground">
              Pricing
            </a>
            <Link to="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link to="/signup" className="hover:text-foreground">
              Create Workspace
            </Link>
            <Link to="/accept-invite" className="hover:text-foreground">
              Accept Invite
            </Link>
          </div>

          <p className="font-mono text-xs text-muted-foreground">
            <CreditCard className="mr-1 inline h-3.5 w-3.5" />
            &copy; {new Date().getFullYear()} TenantOS
          </p>
        </div>
      </footer>
    </div>
  );
}
