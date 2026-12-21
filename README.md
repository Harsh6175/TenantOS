# TenantOS

Multi-tenant B2B SaaS backend built with Node.js, Express, and MongoDB.

## Architecture

- **Master DB (`tenantos_master`)**: Stores tenant registry (`slug`, `dbName`, `status`, `branding`).
- **Tenant DBs (`tenant_<slug>`)**: Isolated database per tenant managed via Mongoose `useDb(..., { useCache: true })`.
- **Subdomain Routing**: Resolves tenant context from `Host` (e.g. `acme.localhost:5000`), with `x-tenant-slug` supported in non-production environments.
- **Tenant-Bound JWTs**: Tokens encode `tenantId` and `tenantSlug` and are rejected if replayed on another tenant's subdomain.
- **Dynamic RBAC**: Permissions (`resource:action`) are stored per role in each tenant's database and evaluated by `authorize(resource, action)`.

## Setup

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

## Run Tests

```bash
cd backend
npm test
```

## Core Endpoints

- `POST /api/platform/tenants` — Onboard a new tenant workspace and seed Admin role/user
- `GET /api/platform/tenants/:slug/availability` — Check subdomain availability
- `GET /api/public/tenant-config` — Fetch tenant white-label branding
- `POST /api/auth/login` — Tenant-scoped login
- `GET /api/auth/me` — Current user and permissions
- `GET /api/permissions` — List available permissions
- `GET/POST/PUT/DELETE /api/roles` — Manage dynamic RBAC roles
- `GET/POST /api/users`, `PATCH /api/users/:id/role` — Manage tenant users
- `PATCH /api/tenant/branding` — Update tenant branding
- `GET/POST/PUT/DELETE /api/projects` — Tenant-isolated projects
- `GET/PUT /api/billing` — Tenant-isolated billing settings
