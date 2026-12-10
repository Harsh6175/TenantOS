# TenantOS — Multi-Tenant B2B SaaS Platform (MERN)

Enterprise-grade Multi-Tenant B2B SaaS starter & reference architecture built with **React + Vite + Tailwind CSS + shadcn/ui** on the frontend and **Node.js + Express + MongoDB/Mongoose** on the backend.

## Features Implemented
1. **Multi-Tenant Authentication & Workspace Switching** — Tenant-scoped login, JWT claim inspection (`sub`, `tenantId`, `roleId`, `tokenVersion`), and instant switching across isolated organizations.
2. **Tenant-Specific Dashboards** — Real-time KPIs, API throughput charts, quota monitors, and tenant-isolated operational logs.
3. **Dynamic Company Branding & White-Labeling** — Runtime CSS variable injection for primary/accent colors, logo mark, custom domain, border radius, and live login/email template preview.
4. **User Management & Invitations** — Searchable member directory, role reassignment, suspension, removal, and expiring invitation token generator.
5. **Admin, Manager, Viewer & Custom Roles** — System-protected baseline roles plus custom role creation/cloning.
6. **Granular Permission Management** — Interactive `resource:action` permission matrix with instant navigation and UI enforcement.
7. **Tenant Data Isolation Inspector** — Live verification of `tenantId` query scoping, cross-tenant IDOR blocking simulation, and immutable audit trail.
8. **Billing & API Usage Dashboard** — Plan tier management, seat & API call metering, invoice history, and one-time scoped API key vault.
9. **Protected Routes & Permission-Based Navigation** — Declarative `<ProtectedRoute permission="..." />` guards and dynamic sidebar filtering.

## Quick Start (Frontend)

```bash
cd client
npm install
npm run dev
```

To connect a live Express backend later, create `client/.env`:
```env
VITE_API_URL=http://localhost:5000/api/v1
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete system design, Mongoose isolation plugin, and RBAC specification.
