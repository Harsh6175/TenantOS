import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';

process.env.DB_FILE_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { tenantStore, TenantIsolationError } = await import('../src/repositories/tenantStore.js');
const { Role } = await import('../src/models/Role.js');

let server;
let baseUrl;

async function api(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.tenantId ? { 'X-Tenant-ID': options.tenantId } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, headers: res.headers };
}

describe('TenantOS Express API & Multi-Tenant Isolation', () => {
  before(async () => {
    await tenantStore.init();
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('returns health status', async () => {
    const res = await api('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.service, 'tenantos-api');
  });

  it('enforces tenantId isolation in both tenantStore and Mongoose tenantIsolationPlugin', async () => {
    assert.throws(
      () => tenantStore.queryCollection('members', null),
      TenantIsolationError
    );

    // Verify Mongoose plugin rejects queries missing tenantId without executing against MongoDB
    const query = Role.find({});
    await assert.rejects(
      () => query.exec(),
      /TenantIsolationError/
    );
  });

  it('authenticates demo user, switches tenants, and blocks cross-tenant X-Tenant-ID spoofing', async () => {
    const loginRes = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'maya@acme.io',
        password: 'Password123!',
        workspaceSlug: 'acme-cloud',
      }),
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.claims.tenantId, 'ten_acme');
    assert.equal(loginRes.body.claims.roleName, 'Admin');

    const token = loginRes.body.accessToken;

    // Valid tenant snapshot
    const snapRes = await api('/tenant/snapshot', {
      token,
      tenantId: 'ten_acme',
    });
    assert.equal(snapRes.status, 200);
    assert.equal(snapRes.body.tenant.id, 'ten_acme');
    assert.ok(snapRes.body.members.every((m) => m.tenantId === 'ten_acme'));

    // Spoofed foreign X-Tenant-ID header must be blocked with 403
    const spoofRes = await api('/tenant/snapshot', {
      token,
      tenantId: 'ten_northstar',
    });
    assert.equal(spoofRes.status, 403);
    assert.match(spoofRes.body.error, /Cross-tenant header mismatch/i);

    // Switch tenant via verified membership
    const switchRes = await api('/auth/switch-tenant', {
      method: 'POST',
      token,
      tenantId: 'ten_acme',
      body: JSON.stringify({ tenantId: 'ten_northstar' }),
    });
    assert.equal(switchRes.status, 200);
    assert.equal(switchRes.body.claims.tenantId, 'ten_northstar');
    assert.equal(switchRes.body.claims.roleName, 'Manager');
  });

  it('enforces granular RBAC permissions and logs denied attempts', async () => {
    const viewerLogin = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'noah@acme.io',
        password: 'Password123!',
        workspaceSlug: 'acme-cloud',
      }),
    });
    assert.equal(viewerLogin.status, 200);
    const viewerToken = viewerLogin.body.accessToken;

    const inviteAttempt = await api('/users/invite', {
      method: 'POST',
      token: viewerToken,
      tenantId: 'ten_acme',
      body: JSON.stringify({
        email: 'blocked@acme.io',
        roleId: 'rol_acme_viewer',
        name: 'Blocked User',
      }),
    });
    assert.equal(inviteAttempt.status, 403);
    assert.match(inviteAttempt.body.error, /users:invite/);
  });

  it('provisions a new workspace, invites a user, verifies & accepts invite token, and rotates tokenVersion', async () => {
    const signupRes = await api('/auth/register-workspace', {
      method: 'POST',
      body: JSON.stringify({
        companyName: 'Helios Robotics',
        slug: 'helios-robotics',
        plan: 'growth',
        region: 'us-west-2',
        primaryColor: '#0F172A',
        accentColor: '#0284C7',
        adminName: 'Jordan Vance',
        adminEmail: 'jordan@helios.io',
        password: 'Password123!',
      }),
    });
    assert.equal(signupRes.status, 201);
    assert.equal(signupRes.body.claims.tenantSlug, 'helios-robotics');
    assert.equal(signupRes.body.claims.roleName, 'Admin');

    const adminToken = signupRes.body.accessToken;
    const tenantId = signupRes.body.claims.tenantId;

    // Fetch snapshot to get Viewer role ID
    const snap = await api('/tenant/snapshot', { token: adminToken, tenantId });
    const viewerRole = snap.body.roles.find((r) => r.name === 'Viewer');
    assert.ok(viewerRole);

    // Invite a new member
    const inviteRes = await api('/users/invite', {
      method: 'POST',
      token: adminToken,
      tenantId,
      body: JSON.stringify({
        email: 'alex@helios.io',
        roleId: viewerRole.id,
        name: 'Alex Rivera',
      }),
    });
    assert.equal(inviteRes.status, 201);
    assert.ok(inviteRes.body.rawToken.startsWith('tos_inv_'));

    // Verify invite token publicly
    const verifyRes = await api(
      `/auth/invitations/verify?token=${encodeURIComponent(inviteRes.body.rawToken)}`
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.email, 'alex@helios.io');
    assert.equal(verifyRes.body.tenant.slug, 'helios-robotics');

    // Accept invite token
    const acceptRes = await api('/auth/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({
        token: inviteRes.body.rawToken,
        name: 'Alex Rivera',
        password: 'Password123!',
        title: 'Robotics Engineer',
      }),
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.claims.tenantId, tenantId);
    assert.equal(acceptRes.body.claims.roleName, 'Viewer');

    const alexOldToken = acceptRes.body.accessToken;

    // Admin rotates Alex's role -> tokenVersion increments -> old JWT must fail with 401
    const snapAfter = await api('/tenant/snapshot', { token: adminToken, tenantId });
    const alexMember = snapAfter.body.members.find((m) => m.email === 'alex@helios.io');
    const managerRole = snapAfter.body.roles.find((r) => r.name === 'Manager');

    const roleUpdateRes = await api(`/users/${alexMember.id}/role`, {
      method: 'PATCH',
      token: adminToken,
      tenantId,
      body: JSON.stringify({ roleId: managerRole.id }),
    });
    assert.equal(roleUpdateRes.status, 200);
    assert.equal(roleUpdateRes.body.tokenVersion, 2);

    const staleRes = await api('/tenant/snapshot', {
      token: alexOldToken,
      tenantId,
    });
    assert.equal(staleRes.status, 401);
  });

  it('issues, verifies, and revokes SHA-256 scoped API keys and settles invoices', async () => {
    const loginRes = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'maya@acme.io',
        password: 'Password123!',
        workspaceSlug: 'acme-cloud',
      }),
    });
    const token = loginRes.body.accessToken;
    const tenantId = loginRes.body.claims.tenantId;

    // Issue API key
    const createKeyRes = await api('/api-keys', {
      method: 'POST',
      token,
      tenantId,
      body: JSON.stringify({
        name: 'CI Telemetry Pipeline',
        scopes: ['dashboard:view', 'audit:read'],
      }),
    });
    assert.equal(createKeyRes.status, 201);
    const rawKey = createKeyRes.body.rawKey;
    const keyId = createKeyRes.body.record.id;

    // Verify allowed scope
    const okVerify = await api('/api-keys/verify', {
      method: 'POST',
      token,
      tenantId,
      body: JSON.stringify({ rawKey, requiredScope: 'dashboard:view' }),
    });
    assert.equal(okVerify.status, 200);
    assert.equal(okVerify.body.valid, true);

    // Verify disallowed scope
    const deniedScope = await api('/api-keys/verify', {
      method: 'POST',
      token,
      tenantId,
      body: JSON.stringify({ rawKey, requiredScope: 'billing:manage' }),
    });
    assert.equal(deniedScope.status, 200);
    assert.equal(deniedScope.body.valid, false);
    assert.equal(deniedScope.body.status, 403);

    // Revoke key and verify 401
    const revokeRes = await api(`/api-keys/${keyId}`, {
      method: 'DELETE',
      token,
      tenantId,
    });
    assert.equal(revokeRes.status, 200);

    const revokedVerify = await api('/api-keys/verify', {
      method: 'POST',
      token,
      tenantId,
      body: JSON.stringify({ rawKey, requiredScope: 'dashboard:view' }),
    });
    assert.equal(revokedVerify.body.valid, false);
    assert.equal(revokedVerify.body.status, 401);

    // Pay open invoice
    const payRes = await api('/billing/invoices/INV-2026-12/pay', {
      method: 'POST',
      token,
      tenantId,
    });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.body.status, 'paid');
  });
});
