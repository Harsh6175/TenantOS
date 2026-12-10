import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { RBACProvider } from '@/context/RBACContext';
import { TenantProvider } from '@/context/TenantContext';
import { ProtectedRoute } from '@/components/guards/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { BillingPage } from '@/pages/BillingPage';
import { BrandingPage } from '@/pages/BrandingPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { LoginPage } from '@/pages/LoginPage';
import { RolesPage } from '@/pages/RolesPage';
import { SecurityPage } from '@/pages/SecurityPage';
import { UsersPage } from '@/pages/UsersPage';

function RootRedirect() {
  const { isAuthenticated } = useAuth();
  return <Navigate to={isAuthenticated ? '/app' : '/login'} replace />;
}

function LoginGuard() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/app" replace /> : <LoginPage />;
}

export function App() {
  return (
    <AuthProvider>
      <TenantProvider>
        <RBACProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<LoginGuard />} />

              <Route
                path="/app"
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route
                  index
                  element={
                    <ProtectedRoute requiredPermissions={['dashboard:view']}>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="users"
                  element={
                    <ProtectedRoute requiredPermissions={['users:read']}>
                      <UsersPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="roles"
                  element={
                    <ProtectedRoute requiredPermissions={['roles:read']}>
                      <RolesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="branding"
                  element={
                    <ProtectedRoute requiredPermissions={['branding:read']}>
                      <BrandingPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="billing"
                  element={
                    <ProtectedRoute requiredPermissions={['billing:read']}>
                      <BillingPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="security"
                  element={
                    <ProtectedRoute requiredPermissions={['audit:read']}>
                      <SecurityPage />
                    </ProtectedRoute>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </RBACProvider>
      </TenantProvider>
    </AuthProvider>
  );
}

export default App;
