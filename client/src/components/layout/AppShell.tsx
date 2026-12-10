import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Eye, X } from 'lucide-react';
import { useRBAC } from '@/context/RBACContext';
import { useTenant } from '@/context/TenantContext';
import { SidebarNav } from '@/components/layout/SidebarNav';
import { TopBar } from '@/components/layout/TopBar';
import { Button } from '@/components/ui/button';

export function AppShell() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isSimulatingRole, effectiveRole, activeRole, setSimulatedRoleId } = useRBAC();
  const { error } = useTenant();

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarNav />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-card shadow-xl">
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-2 top-2.5 z-20"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </Button>
            <SidebarNav onNavigate={() => setMobileMenuOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        {isSimulatingRole && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 lg:px-6">
            <div className="flex items-center gap-2">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>RBAC Preview Mode:</strong> Viewing workspace navigation and guards as{' '}
                <strong>{effectiveRole?.name}</strong> (your actual JWT role remains{' '}
                <strong>{activeRole?.name}</strong>).
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-6 border-amber-300 bg-white px-2 text-[11px]"
              onClick={() => setSimulatedRoleId(null)}
            >
              Exit Preview
            </Button>
          </div>
        )}

        {error && (
          <div className="border-b border-red-200 bg-red-50 px-6 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <main className="flex-1 px-4 py-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
