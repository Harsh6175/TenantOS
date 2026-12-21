import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

const require = createRequire(import.meta.url);
const app = require('../app');
const { connectMaster, closeMaster } = require('../db/masterConnection');
const { clearConnectionCache } = require('../db/connectionManager');

let mongoServer;
let tokenA;
let tokenB;
let projectAId;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectMaster(mongoServer.getUri('tenantos_master'));
}, 60000);

afterAll(async () => {
  clearConnectionCache();
  await closeMaster();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('TenantOS Multi-Tenant Isolation & RBAC', () => {
  it('onboards two independent tenants on the platform', async () => {
    const resA = await request(app).post('/api/platform/tenants').send({
      companyName: 'Acme Corp',
      slug: 'acme',
      adminName: 'Alice',
      adminEmail: 'alice@acme.com',
      adminPassword: 'password123',
      branding: { primaryColor: '#111827' },
    });

    expect(resA.status).toBe(201);
    expect(resA.body.tenant.slug).toBe('acme');
    tokenA = resA.body.token;

    const resB = await request(app).post('/api/platform/tenants').send({
      companyName: 'Globex Inc',
      slug: 'globex',
      adminName: 'Bob',
      adminEmail: 'bob@globex.com',
      adminPassword: 'password123',
      branding: { primaryColor: '#059669' },
    });

    expect(resB.status).toBe(201);
    expect(resB.body.tenant.slug).toBe('globex');
    tokenB = resB.body.token;
  });

  it('isolates project data across tenant databases', async () => {
    const createRes = await request(app)
      .post('/api/projects')
      .set('Host', 'acme.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Acme Secret Roadmap', description: 'Q4 launch' });

    expect(createRes.status).toBe(201);
    projectAId = createRes.body.project._id;

    const listB = await request(app)
      .get('/api/projects')
      .set('Host', 'globex.localhost:5000')
      .set('Authorization', `Bearer ${tokenB}`);

    expect(listB.status).toBe(200);
    expect(listB.body.projects).toHaveLength(0);

    const fetchAByB = await request(app)
      .get(`/api/projects/${projectAId}`)
      .set('Host', 'globex.localhost:5000')
      .set('Authorization', `Bearer ${tokenB}`);

    expect(fetchAByB.status).toBe(404);
  });

  it('blocks cross-tenant JWT token replay', async () => {
    const res = await request(app)
      .get('/api/projects')
      .set('Host', 'globex.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/does not belong/i);
  });

  it('enforces dynamic RBAC role changes in real time', async () => {
    const roleRes = await request(app)
      .post('/api/roles')
      .set('Host', 'acme.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Billing Viewer',
        permissions: ['billing:read'],
      });

    expect(roleRes.status).toBe(201);
    const viewerRoleId = roleRes.body.role._id;

    const userRes = await request(app)
      .post('/api/users')
      .set('Host', 'acme.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Charlie',
        email: 'charlie@acme.com',
        password: 'password123',
        roleId: viewerRoleId,
      });

    expect(userRes.status).toBe(201);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('Host', 'acme.localhost:5000')
      .send({ email: 'charlie@acme.com', password: 'password123' });

    expect(loginRes.status).toBe(200);
    const charlieToken = loginRes.body.token;

    const readRes = await request(app)
      .get('/api/billing')
      .set('Host', 'acme.localhost:5000')
      .set('Authorization', `Bearer ${charlieToken}`);
    expect(readRes.status).toBe(200);

    const deniedUpdate = await request(app)
      .put('/api/billing')
      .set('Host', 'acme.localhost:5000')
      .set('Authorization', `Bearer ${charlieToken}`)
      .send({ plan: 'growth' });
    expect(deniedUpdate.status).toBe(403);

    // Grant billing:update dynamically as Admin
    const patchRole = await request(app)
      .put(`/api/roles/${viewerRoleId}`)
      .set('Host', 'acme.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ permissions: ['billing:read', 'billing:update'] });
    expect(patchRole.status).toBe(200);

    const allowedUpdate = await request(app)
      .put('/api/billing')
      .set('Host', 'acme.localhost:5000')
      .set('Authorization', `Bearer ${charlieToken}`)
      .send({ plan: 'growth' });
    expect(allowedUpdate.status).toBe(200);
    expect(allowedUpdate.body.billing.plan).toBe('growth');
  });

  it('updates and serves tenant white-label branding independently', async () => {
    const updateRes = await request(app)
      .patch('/api/tenant/branding')
      .set('Host', 'acme.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ primaryColor: '#dc2626', companyName: 'Acme Enterprise' });

    expect(updateRes.status).toBe(200);

    const configA = await request(app)
      .get('/api/public/tenant-config')
      .set('Host', 'acme.localhost:5000');
    expect(configA.status).toBe(200);
    expect(configA.body.branding.primaryColor).toBe('#dc2626');
    expect(configA.body.branding.companyName).toBe('Acme Enterprise');

    const configB = await request(app)
      .get('/api/public/tenant-config')
      .set('Host', 'globex.localhost:5000');
    expect(configB.status).toBe(200);
    expect(configB.body.branding.primaryColor).toBe('#059669');
  });
});
