# TenantOS — Multi-Tenant B2B SaaS Platform (MERN)

Enterprise-grade Multi-Tenant B2B SaaS starter & reference architecture built with **React + Vite + Tailwind CSS + shadcn/ui** on the frontend and **Node.js + Express + MongoDB/Mongoose** on the backend.

## Features Implemented

1. **Multi-Tenant Authentication & Workspace Switching** — Tenant-scoped login (`acme-cloud`, `northstar`, `meridian`), JWT claim inspection (`sub`, `tenantId`, `roleId`, `tokenVersion`), and instant switching across isolated organizations.
2. **Overview Dashboard** — Tenant-specific KPIs (monthly API usage, active seats, P95 latency & SLA, monthly spend), interactive 7-day API usage chart (`Requests` / `Errors` toggle with hover inspection), active workspace users summary, recent tenant-isolated audit events, and JSON telemetry export (`dashboard:export`).
3. **Users & Invites** —
   - Searchable member directory with dynamic case-insensitive filtering by **name and email**.
   - **Role-based filtering** (`All Roles`, `Admin`, `Manager`, `Viewer`, and custom tenant roles) that automatically resets on tenant switch, plus **status filtering** (`All`, `Active`, `Pending`, `Suspended`).
   - **Invite User modal** with Full Name, Email Address, Role selector, required/email-format validation, success notification banner, and automatic addition of the invited user to the users table with **Pending** status.
   - Member profile editing, role reassignment (`tokenVersion` rotation), activate/deactivate controls, confirmation dialog for member removal, and invitation simulate-join/revoke actions.
4. **Roles & Granular RBAC** — System baseline roles (`Admin`, `Manager`, `Viewer`) plus custom tenant-scoped role creation, role detail editing, deletion confirmation, and an interactive `resource:action` permission matrix with staged **Save Permission Changes** / **Discard** controls.
5. **Dynamic Company Branding & White-Labeling** — Logo upload preview (PNG, SVG, JPG, WebP) with fallback monogram, company name, tagline, custom domain, primary & secondary/accent color pickers, enterprise presets, corner radius tokens (`sharp`, `soft`, `round`), live portal preview, and runtime CSS custom property injection.
6. **Billing & API Usage Dashboard** — Interactive API consumption & error chart, subscription plan cards (`Starter`, `Growth`, `Enterprise`) with upgrade confirmation modal, seat & API quota meters, invoice history with downloadable JSON receipts, and one-time scoped API key vault with revocation confirmation.
7. **Isolation & Audit Inspector** — Live decoded JWT claims viewer, interactive cross-tenant IDOR isolation probe (showing `200 OK` allowed vs. `403 Forbidden` denied enforcement), and searchable/filterable tenant audit log (`All`, `Allowed`, `Denied`).
8. **Protected Routes & Permission-Based Navigation** — Declarative `<ProtectedRoute requiredPermissions={[...]} />` guards, dynamic RBAC-filtered sidebar navigation, and an Admin RBAC role previewer.

## Demo Workspaces & Accounts

All demo personas use password **`Password123!`** against the client-side `localStorage` mock store:

| User | Email | Workspace Role(s) |
| --- | --- | --- |
| Maya Lin | `maya@acme.io` | `Admin` @ `acme-cloud` · `Manager` @ `northstar` · `Viewer` @ `meridian` |
| Liam O’Connor | `liam@acme.io` | `Manager` @ `acme-cloud` |
| Noah Patel | `noah@acme.io` | `Viewer` @ `acme-cloud` |

## Integration Status

- **Frontend (`client/`):** Fully interactive React + TypeScript + Tailwind + shadcn/ui application backed by `saasService` and a persistent `localStorage` multi-tenant mock database.
- **Backend (`server/`):** Express + Mongoose models, `tenantIsolationPlugin`, and JWT/RBAC middleware skeletons ready for Phase 2 live endpoint wiring. When `VITE_API_URL` is configured, `apiClient` routes requests to the Express API.

## Quick Start (Frontend)

```bash
cd client
npm install
npm run dev
```

To build for production:
```bash
cd client
npm run build
```

To connect a live Express backend later, create `client/.env`:
```env
VITE_API_URL=http://localhost:5000/api/v1
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete system design, Mongoose isolation plugin, and RBAC specification.
