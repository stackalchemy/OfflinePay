import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NetworkProvider } from './context/NetworkContext';
import { NotificationProvider } from './context/NotificationContext';
import { WalletProvider } from './context/WalletContext';
import { AppLayout } from './layouts/AppLayout';
import { ToastContainer } from './components/common/ToastContainer';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { WalletPage } from './pages/wallet/WalletPage';
import { AuthorizationPage } from './pages/authorization/AuthorizationPage';
import { PaymentsPage } from './pages/payments/PaymentsPage';
import { TransactionsPage } from './pages/transactions/TransactionsPage';
import { DevicesPage } from './pages/devices/DevicesPage';
import { AdminPage } from './pages/admin/AdminPage';

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <NetworkProvider>
        <NotificationProvider>
          <WalletProvider>
            <BrowserRouter>
              <Routes>
                <Route
                  path="/login"
                  element={
                    <PublicOnlyRoute>
                      <LoginPage />
                    </PublicOnlyRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <PublicOnlyRoute>
                      <RegisterPage />
                    </PublicOnlyRoute>
                  }
                />

                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/wallet" element={<WalletPage />} />
                  <Route path="/authorizations" element={<AuthorizationPage />} />
                  <Route path="/payments" element={<PaymentsPage />} />
                  <Route path="/transactions" element={<TransactionsPage />} />
                  <Route path="/devices" element={<DevicesPage />} />
                  <Route path="/admin" element={<AdminPage />} />

                  {/* Convenient route aliases */}
                  <Route path="/send" element={<Navigate to="/payments?tab=send" replace />} />
                  <Route path="/receive" element={<Navigate to="/payments?tab=receive" replace />} />
                  <Route path="/scan" element={<Navigate to="/payments?tab=receive" replace />} />
                </Route>

                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </BrowserRouter>
            <ToastContainer />
          </WalletProvider>
        </NotificationProvider>
      </NetworkProvider>
    </AuthProvider>
  );
}
