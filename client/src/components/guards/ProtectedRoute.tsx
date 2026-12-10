import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useRBAC } from '@/context/RBACContext';
import { Permission } from '@/types/saas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredPermissions?: Permission[];
}

export function ProtectedRoute({
  children,
  requiredPermissions = [],
}: ProtectedRouteProps) {
  const { isAuthenticated } = useAuth();
  const { can, effectiveRole, isSimulatingRole, setSimulatedRoleId } = useRBAC();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requiredPermissions.length > 0 && !can(requiredPermissions)) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center p-4">
        <Card className="w-full max-w-lg border-red-200/80">
          <CardHeader>
            <div className="mb-2 flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-brand bg-red-50 text-red-600">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <Badge variant="destructive">HTTP 403 · RBAC Blocked</Badge>
            </div>
            <CardTitle>Route Access Restricted</CardTitle>
            <CardDescription>
              Your active role (<strong>{effectiveRole?.name || 'Unknown'}</strong>) does not
              hold the required permission(s) to view this module.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-brand border border-border bg-muted/50 p-3">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                Required Permission Scope
              </p>
              <div className="flex flex-wrap gap-1.5">
                {requiredPermissions.map((perm) => (
                  <code
                    key={perm}
                    className="rounded border border-border bg-card px-2 py-0.5 font-mono text-xs text-foreground"
                  >
                    {perm}
                  </code>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/app">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Return to Overview
                </Link>
              </Button>
              {isSimulatingRole && (
                <Button
                  size="sm"
                  variant="accent"
                  onClick={() => setSimulatedRoleId(null)}
                >
                  Exit Role Preview
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
