# TenantOS — Multi-Tenant B2B SaaS Architecture

## 1. Architectural Overview

TenantOS is a **Multi-Tenant B2B SaaS Platform** built on the **MERN** stack (MongoDB, Express.js, React, Node.js) with **Logical Tenant Isolation (Shared Database, Shared Collections, Mandatory `tenantId` Partitioning)**, **Stateless JWT + Refresh Rotation**, **Granular Resource-Action RBAC**, and **Dynamic Runtime White-Labeling**.

```text
TenantOS/
├── ARCHITECTURE.md                  # System architecture, security model & API contracts
├── README.md                        # Setup guide & project structure
├── client/                          # React + Vite + Tailwind CSS + shadcn/ui SPA
│   ├── index.html
│   ├── components.json              # shadcn/ui configuration
│   ├── package.json
│   └── src/
│       ├── main.tsx
│       ├── App.tsx                  # Providers + Router + ProtectedRoutes
│       ├── index.css                # Design tokens, Geist typography & white-label CSS vars
│       ├── types/
│       │   └── saas.ts              # Strict TypeScript domain contracts (User, Tenant, Role, Permission, Billing, Audit)
│       ├── lib/
│       │   ├── utils.ts             # cn() class merger & formatters
│       │   ├── permissions.ts       # Permission catalog, evaluator, route/nav guards
│       │   └── apiClient.ts         # HTTP client (JWT + X-Tenant-ID headers + Mock/Express switch)
│       ├── services/
│       │   ├── mockDatabase.ts      # Stateful tenant-isolated mock store (persists to localStorage)
│       │   └── saasService.ts       # Unified API service (calls Express when VITE_API_URL set, else mockDatabase)
│       ├── context/
│       │   ├── TenantContext.tsx    # Active tenant, branding CSS var injection, tenant switcher
│       │   ├── AuthContext.tsx      # Multi-tenant login, JWT session, token claims, workspace switch
│       │   └── RBACContext.tsx      # Permission checks (can, canAny, canAll), role CRUD, matrix updates
│       ├── components/
│       │   ├── ui/                  # Reusable shadcn/ui primitives (Button, Card, Badge, Table, Dialog, Tabs, Switch, Input, Select, Avatar, Separator)
│       │   ├── layout/
│       │   │   ├── AppShell.tsx     # Responsive sidebar + top command bar + mobile drawer
│       │   │   ├── SidebarNav.tsx   # Permission-filtered navigation items
│       │   │   └── TopBar.tsx       # Tenant indicator, RBAC role simulator/switcher, session badge
│       │   └── guards/
│       │       └── ProtectedRoute.tsx # Route + granular permission guard + Access Denied fallback
│       └── pages/
│           ├── LoginPage.tsx        # Multi-tenant workspace sign-in & quick demo personas
│           ├── DashboardPage.tsx    # Tenant-specific KPIs, isolated telemetry, usage charts & activity
│           ├── UsersPage.tsx        # Directory, role assignment, invite flow with expiring token & revocation
│           ├── RolesPage.tsx        # Admin/Manager/Viewer + Custom Role builder & granular permission matrix
│           ├── BrandingPage.tsx     # Dynamic white-label studio (colors, logo, domain, live email/login preview)
│           ├── BillingPage.tsx      # Subscription tiers, seat/API quota meters, invoices & hashed API key vault
│           └── SecurityPage.tsx     # Tenant data isolation inspector, JWT claims decoder & audit logs
└── server/                          # Node.js + Express.js + Mongoose Backend Architecture
    ├── package.json
    └── src/
        ├── app.js                   # Express app setup (Helmet, CORS, rate-limit, routes)
        ├── middleware/
        │   ├── authenticate.js      # JWT verification + tokenVersion revocation check
        │   ├── tenantContext.js     # Extracts & validates tenantId, blocks cross-tenant IDOR
        │   └── authorize.js         # Granular RBAC middleware (`requirePermission('users:invite')`)
        ├── models/
        │   ├── Tenant.js            # Tenant metadata, plan tier, branding config, custom domain
        │   ├── Membership.js        # User <-> Tenant <-> Role join (supports multi-workspace users)
        │   ├── Role.js              # System & custom tenant-scoped roles with permission arrays
        │   ├── Invitation.js        # SHA-256 hashed invite tokens with TTL expiration
        │   ├── ApiKey.js            # Prefix + SHA-256 hashed tenant API keys with scopes
        │   └── AuditLog.js          # Immutable security & admin action ledger
        └── plugins/
            └── tenantIsolationPlugin.js # Mongoose plugin enforcing `tenantId` on find/update/delete
```

---

## 2. Multi-Tenancy & Data Isolation Strategy

### Model: Shared Database with Enforced `tenantId` Partitioning
Every tenant-owned collection (`Membership`, `Role`, `Invitation`, `ApiKey`, `ProjectResource`, `AuditLog`) contains an indexed `tenantId: ObjectId` field.

### Defense-in-Depth Isolation Layers
1. **Transport & Auth Boundary (`authenticate.js`)**:
   - Access JWT carries `{ sub: userId, tenantId, roleId, tokenVersion }`.
   - The server **never trusts** a `tenantId` sent in the request body or query params for authorization; it derives `req.tenantId` exclusively from the verified JWT (or validates `X-Tenant-ID` against the user's verified `Membership` records during workspace switching).
2. **ORM / Mongoose Query Enforcement (`tenantIsolationPlugin.js`)**:
   - All tenant-scoped schemas attach a Mongoose plugin that hooks `pre('find')`, `pre('findOne')`, `pre('countDocuments')`, `pre('findOneAndUpdate')`, and `pre('deleteOne')`.
   - If a query omits `tenantId` (unless explicitly flagged for internal system jobs), the middleware throws an isolation error—eliminating accidental developer omissions (IDOR / Broken Object Level Authorization).
3. **API Key Scoping**:
   - Tenant API keys use a visible prefix (`tos_live_ac_...`) + 256-bit random secret stored **only as a SHA-256 hash** alongside `tenantId` and allowed `scopes[]`.

---

## 3. Authentication & Session Security

- **Access Token (JWT, 15m TTL)**: Signed with RS256/HS256, held in memory (or short-lived client state), containing `sub`, `tenantId`, `roleId`, `tokenVersion`.
- **Refresh Token (7d TTL)**: Stored in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie with **refresh token rotation** and reuse detection.
- **Token Revocation (`tokenVersion`)**: Updating a user's role, suspending a member, or changing passwords increments `tokenVersion` so existing access tokens fail validation immediately.
- **Multi-Workspace Membership**: A single email identity (`User`) can belong to multiple organizations (`Membership`), each with its own `roleId`, `status`, and isolated data view. Switching workspaces issues a new tenant-scoped JWT.

---

## 4. Advanced RBAC Model (`resource:action`)

Permissions follow a strict `resource:action` schema so UI navigation, action buttons, and Express routes share one canonical source of truth:

| Resource | Actions |
| --- | --- |
| `dashboard` | `view`, `export` |
| `users` | `read`, `invite`, `update_role`, `suspend`, `remove` |
| `roles` | `read`, `create`, `update`, `delete` |
| `branding` | `read`, `write` |
| `billing` | `read`, `manage`, `view_invoices` |
| `api_keys` | `read`, `create`, `revoke` |
| `audit` | `read`, `export` |
| `security` | `inspect` |

- **System Roles** (non-deletable, per-tenant seeded): `Admin` (full tenant control), `Manager` (operations, team invites, billing read, no role deletion or security overwrite), `Viewer` (read-only access to dashboards and permitted views).
- **Custom Roles**: Tenant Admins can create custom roles (e.g., `Billing Auditor`, `Brand Editor`, `Security Analyst`) with exact checkbox-level permissions.
- **Privilege Escalation Prevention**: Users cannot assign a role containing permissions they do not possess themselves, and cannot remove or demote the last active `Admin` of a tenant.

---

## 5. Dynamic White-Labeling Engine

Each `Tenant` document stores a `branding` subdocument:
- `companyName`, `tagline`, `customDomain`, `supportEmail`
- `logoText`, `logoUrl`, `faviconUrl`
- `primaryColor` (hex), `accentColor` (hex), `surfaceTheme` (`light` | `slate`), `radius` (`sharp` | `soft` | `round`)

On login or tenant switch, `TenantContext` sanitizes hex colors, computes accessible foreground contrast (`#ffffff` vs `#0f172a`), and injects CSS Custom Properties onto `document.documentElement`:
- `--brand-primary`, `--brand-primary-fg`, `--brand-accent`, `--brand-ring`, `--brand-radius`

This allows the entire sidebar, active states, primary CTAs, badges, and login/email previews to re-skin instantaneously without page reloads or CSS bundle rebuilds.

---

## 6. REST API Contract Summary (Backend-Ready)

| Method | Endpoint | Middleware | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Public (Rate-limited) | Authenticate & return tenant-scoped JWT + workspaces |
| `POST` | `/api/v1/auth/switch-tenant` | `authenticate` | Verify `Membership` & issue fresh JWT for target `tenantId` |
| `GET` | `/api/v1/tenant/current` | `authenticate`, `tenantContext` | Fetch active tenant profile & white-label config |
| `PATCH` | `/api/v1/tenant/branding` | `authenticate`, `tenantContext`, `authorize('branding:write')` | Update white-label theme & custom domain |
| `GET` | `/api/v1/users` | `authenticate`, `tenantContext`, `authorize('users:read')` | List tenant members & pending invitations |
| `POST` | `/api/v1/users/invite` | `authenticate`, `tenantContext`, `authorize('users:invite')` | Create hashed invitation token with TTL |
| `PATCH` | `/api/v1/users/:id/role` | `authenticate`, `tenantContext`, `authorize('users:update_role')` | Update member role & increment `tokenVersion` |
| `GET` | `/api/v1/roles` | `authenticate`, `tenantContext`, `authorize('roles:read')` | List system & custom roles for active tenant |
| `POST` | `/api/v1/roles` | `authenticate`, `tenantContext`, `authorize('roles:create')` | Create custom role with validated permission set |
| `PUT` | `/api/v1/roles/:id` | `authenticate`, `tenantContext`, `authorize('roles:update')` | Update custom role permissions |
| `GET` | `/api/v1/billing/summary` | `authenticate`, `tenantContext`, `authorize('billing:read')` | Plan limits, seat/API usage metrics, invoices |
| `POST` | `/api/v1/api-keys` | `authenticate`, `tenantContext`, `authorize('api_keys:create')` | Generate scoped key (raw shown once, SHA-256 stored) |
| `GET` | `/api/v1/audit-logs` | `authenticate`, `tenantContext`, `authorize('audit:read')` | Tenant-isolated security & admin audit stream |
