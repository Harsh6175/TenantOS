import React, { useEffect, useRef, useState } from 'react';
import { Globe, ImagePlus, Mail, Palette, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { useRBAC } from '@/context/RBACContext';
import { applyBrandingToRoot, useTenant } from '@/context/TenantContext';
import { getContrastForeground, hexToTint } from '@/lib/utils';
import { RadiusPreset, SurfaceTheme, TenantBranding } from '@/types/saas';
import { StatusAlert, StatusBanner } from '@/components/shared/StatusAlert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const DEFAULT_PRIMARY_COLOR = '#0F172A';
const DEFAULT_ACCENT_COLOR = '#0284C7';
const DEFAULT_COMPANY_NAMES: Record<string, string> = {
  ten_acme: 'Acme Cloud',
  ten_northstar: 'Northstar Freight OS',
  ten_meridian: 'Meridian Portal',
};

const ALLOWED_LOGO_EXTENSIONS = ['png', 'jpg', 'jpeg', 'svg'];
const ALLOWED_LOGO_MIME_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'];
const MAX_LOGO_SIZE_BYTES = 512 * 1024;

const BRAND_PRESETS: Array<{ name: string; primary: string; accent: string }> = [
  { name: 'Slate Cobalt', primary: '#0F172A', accent: '#0284C7' },
  { name: 'Forest Emerald', primary: '#064E3B', accent: '#059669' },
  { name: 'Carbon Amber', primary: '#18181B', accent: '#D97706' },
  { name: 'Oceanic Teal', primary: '#134E4A', accent: '#0D9488' },
];

export function BrandingPage() {
  const { snapshot, updateBranding } = useTenant();
  const { can } = useRBAC();
  const canEdit = can('branding:write');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState<TenantBranding | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<StatusBanner | null>(null);

  useEffect(() => {
    if (snapshot?.tenant.branding) {
      setForm(snapshot.tenant.branding);
    }
  }, [snapshot?.tenant.id, snapshot?.tenant.branding]);

  // Inject CSS custom properties immediately as the form changes for a live preview,
  // restoring the last saved branding when leaving without saving.
  useEffect(() => {
    if (!form) return;
    applyBrandingToRoot(form);
    return () => applyBrandingToRoot(snapshot?.tenant.branding);
  }, [form, snapshot?.tenant.branding]);

  if (!snapshot || !form) return null;

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const isAllowedType =
      (file.type === '' || ALLOWED_LOGO_MIME_TYPES.includes(file.type)) &&
      ALLOWED_LOGO_EXTENSIONS.includes(extension);

    if (!isAllowedType) {
      setStatus({
        type: 'err',
        text: `Unsupported file "${file.name}". Upload a PNG, JPG, JPEG, or SVG image (max 512 KB).`,
      });
      return;
    }
    if (file.size > MAX_LOGO_SIZE_BYTES) {
      setStatus({
        type: 'err',
        text: `"${file.name}" is ${(file.size / 1024).toFixed(0)} KB. Company logo images must be 512 KB or smaller.`,
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => (prev ? { ...prev, logoUrl: reader.result as string } : prev));
        setStatus({
          type: 'ok',
          text: `Loaded "${file.name}" into live preview. Save branding to apply it to the workspace.`,
        });
      }
    };
    reader.onerror = () => {
      setStatus({
        type: 'err',
        text: `Could not read "${file.name}". Please try another PNG, JPG, JPEG, or SVG image.`,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleClearLogo = () => {
    setForm({ ...form, logoUrl: '' });
    if (fileInputRef.current) fileInputRef.current.value = '';
    setStatus({
      type: 'ok',
      text: 'Logo removed from preview. Save branding to update the workspace.',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setStatus({ type: 'loading', text: 'Saving tenant branding and injecting theme tokens...' });
    try {
      await updateBranding(form);
      setStatus({
        type: 'ok',
        text: `Saved white-label configuration for ${form.companyName} and applied live CSS variables.`,
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save branding',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetToSaved = () => {
    setForm(snapshot.tenant.branding);
    setStatus(null);
  };

  const handleResetToDefault = () => {
    setForm({
      ...form,
      companyName: DEFAULT_COMPANY_NAMES[snapshot.tenant.id] || snapshot.tenant.name,
      primaryColor: DEFAULT_PRIMARY_COLOR,
      accentColor: DEFAULT_ACCENT_COLOR,
      radius: 'soft',
      surfaceTheme: 'light',
    });
    setStatus(null);
  };

  const previewRadius =
    form.radius === 'sharp' ? '4px' : form.radius === 'round' ? '14px' : '8px';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Dynamic White-Labeling & Branding
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Customize tenant logo, company name, primary & secondary colors, and custom domain via
            runtime CSS Custom Properties.
          </p>
        </div>
        {!canEdit && <Badge variant="outline">Read-Only (requires branding:write)</Badge>}
      </div>

      <StatusAlert status={status} onDismiss={() => setStatus(null)} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Branding Form */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-brand-accent" />
              Tenant Theme Configuration
            </CardTitle>
            <CardDescription>
              Isolated strictly to <code className="font-mono text-xs">{snapshot.tenant.id}</code>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-5">
              {/* Logo Upload + Monogram */}
              <div className="rounded-brand border border-border bg-muted/30 p-4">
                <Label className="mb-2 block">Company Logo & Fallback Monogram</Label>
                <div className="flex flex-wrap items-center gap-4">
                  {form.logoUrl ? (
                    <img
                      src={form.logoUrl}
                      alt={`${form.companyName} logo preview`}
                      className="h-12 w-12 rounded-brand border border-border bg-white object-contain p-1"
                    />
                  ) : (
                    <div
                      className="flex h-12 w-12 items-center justify-center text-sm font-bold shadow-sm"
                      style={{
                        backgroundColor: form.primaryColor,
                        color: getContrastForeground(form.primaryColor),
                        borderRadius: previewRadius,
                      }}
                    >
                      {form.logoText || 'TO'}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
                      disabled={!canEdit}
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canEdit}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      {form.logoUrl ? 'Replace Logo' : 'Upload Company Logo'}
                    </Button>
                    {form.logoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!canEdit}
                        className="text-xs text-red-600 hover:text-red-700"
                        onClick={handleClearLogo}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove Logo
                      </Button>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      PNG, JPG, JPEG or SVG (max 512 KB)
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="company-name">White-Label Company Name</Label>
                  <Input
                    id="company-name"
                    required
                    disabled={!canEdit}
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="logo-text">Monogram (Fallback, Max 4 chars)</Label>
                  <Input
                    id="logo-text"
                    maxLength={4}
                    disabled={!canEdit}
                    value={form.logoText}
                    onChange={(e) => setForm({ ...form, logoText: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tagline">Portal Tagline</Label>
                <Input
                  id="tagline"
                  disabled={!canEdit}
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="custom-domain">Custom Domain (CNAME)</Label>
                  <div className="relative">
                    <Globe className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="custom-domain"
                      disabled={!canEdit}
                      className="pl-9 font-mono text-xs"
                      value={form.customDomain}
                      onChange={(e) => setForm({ ...form, customDomain: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="support-email">Branded Support Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="support-email"
                      type="email"
                      disabled={!canEdit}
                      className="pl-9 text-xs"
                      value={form.supportEmail}
                      onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Quick Theme Presets */}
              <div className="space-y-2">
                <Label>Enterprise Palette Presets</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {BRAND_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        setForm({
                          ...form,
                          primaryColor: preset.primary,
                          accentColor: preset.accent,
                        })
                      }
                      className="flex items-center gap-2 rounded-brand border border-border bg-card px-2.5 py-2 text-left text-xs hover:bg-muted/50 disabled:opacity-50"
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-black/10"
                        style={{
                          background: `linear-gradient(135deg, ${preset.primary} 50%, ${preset.accent} 50%)`,
                        }}
                      />
                      <span className="truncate font-medium">{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Color Inputs */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="primary-color">Primary Brand Color</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={form.primaryColor}
                      onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                      className="h-9 w-11 cursor-pointer rounded border border-border bg-card p-1"
                    />
                    <Input
                      id="primary-color"
                      disabled={!canEdit}
                      className="font-mono text-xs"
                      value={form.primaryColor}
                      onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="accent-color">Secondary / Accent Color</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={!canEdit}
                      value={form.accentColor}
                      onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                      className="h-9 w-11 cursor-pointer rounded border border-border bg-card p-1"
                    />
                    <Input
                      id="accent-color"
                      disabled={!canEdit}
                      className="font-mono text-xs"
                      value={form.accentColor}
                      onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Radius & Surface Tokens */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Component Corner Radius</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['sharp', 'soft', 'round'] as RadiusPreset[]).map((rad) => (
                      <button
                        key={rad}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setForm({ ...form, radius: rad })}
                        className={`rounded-brand border px-3 py-2 text-xs font-medium capitalize transition-colors ${
                          form.radius === rad
                            ? 'border-brand-accent bg-brand-tint text-brand-accent'
                            : 'border-border bg-card text-muted-foreground hover:bg-muted'
                        }`}
                      >
                        {rad}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Workspace Surface Theme</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['light', 'slate'] as SurfaceTheme[]).map((theme) => (
                      <button
                        key={theme}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setForm({ ...form, surfaceTheme: theme })}
                        className={`rounded-brand border px-3 py-2 text-xs font-medium capitalize transition-colors ${
                          (form.surfaceTheme || 'light') === theme
                            ? 'border-brand-accent bg-brand-tint text-brand-accent'
                            : 'border-border bg-card text-muted-foreground hover:bg-muted'
                        }`}
                      >
                        {theme}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button type="submit" disabled={saving}>
                    <Sparkles className="h-4 w-4" />
                    {saving ? 'Applying Theme...' : 'Save Branding'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={handleResetToSaved}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={saving}
                    onClick={handleResetToDefault}
                  >
                    Reset to Default
                  </Button>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Live White-Label Preview */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Live Branded Portal Preview</CardTitle>
              <CardDescription>
                Real-time preview of your tenant’s branded sign-in & navigation shell.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div
                className="border border-border bg-muted/30 p-5"
                style={{ borderRadius: previewRadius }}
              >
                <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2.5">
                    {form.logoUrl ? (
                      <img
                        src={form.logoUrl}
                        alt="Live preview logo"
                        className="h-8 w-8 border border-border bg-white object-contain p-0.5"
                        style={{ borderRadius: previewRadius }}
                      />
                    ) : (
                      <div
                        className="flex h-8 w-8 items-center justify-center text-xs font-bold shadow-sm"
                        style={{
                          backgroundColor: form.primaryColor,
                          color: getContrastForeground(form.primaryColor),
                          borderRadius: previewRadius,
                        }}
                      >
                        {form.logoText || 'TO'}
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-semibold text-foreground">{form.companyName}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        https://{form.customDomain}
                      </p>
                    </div>
                  </div>
                  <span
                    className="px-2 py-0.5 text-[10px] font-semibold uppercase"
                    style={{
                      backgroundColor: hexToTint(form.accentColor, 0.14),
                      color: form.accentColor,
                      borderRadius: '9999px',
                    }}
                  >
                    SSO Active
                  </span>
                </div>

                <p className="text-xs text-muted-foreground">{form.tagline}</p>

                <div className="mt-4 space-y-2.5">
                  <div
                    className="border border-border bg-card px-3 py-2 text-xs text-muted-foreground"
                    style={{ borderRadius: previewRadius }}
                  >
                    alex@{form.customDomain || 'company.io'}
                  </div>
                  <div
                    className="flex h-9 items-center justify-center text-xs font-semibold shadow-sm"
                    style={{
                      backgroundColor: form.accentColor,
                      color: getContrastForeground(form.accentColor),
                      borderRadius: previewRadius,
                    }}
                  >
                    Continue to {form.companyName}
                  </div>
                </div>

                <p className="mt-4 text-center text-[11px] text-muted-foreground">
                  Support: {form.supportEmail}
                </p>
              </div>

              <div className="rounded-brand border border-border bg-card p-3.5">
                <p className="mb-2 text-xs font-semibold text-foreground">
                  Injected CSS Custom Properties
                </p>
                <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-muted-foreground">
                  {`:root {\n  --brand-primary: ${form.primaryColor};\n  --brand-accent: ${form.accentColor};\n  --brand-radius: ${previewRadius};\n  --surface-theme: ${form.surfaceTheme || 'light'};\n}`}
                </pre>
                <p className="mt-2.5 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
                  Branded login portal route:{' '}
                  <a
                    href={`/portal/${snapshot.tenant.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-brand-accent hover:underline"
                  >
                    /portal/{snapshot.tenant.slug}
                  </a>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
