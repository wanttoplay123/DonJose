import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { SincronizacionTiempoReal } from './components/SincronizacionTiempoReal';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { AbonosPage } from './pages/AbonosPage';
import { CalendarioPage } from './pages/CalendarioPage';
import { ClienteDetallePage } from './pages/ClienteDetallePage';
import { ClientesPage } from './pages/ClientesPage';
import { CreditoDetallePage } from './pages/CreditoDetallePage';
import { CreditosPage } from './pages/CreditosPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { ReportesPage } from './pages/ReportesPage';

function RutaProtegida() {
  const { usuario } = useAuth();
  if (!usuario) return <Navigate to="/login" replace />;
  return <Layout />;
}

function App() {
  return (
    <AuthProvider>
      <SincronizacionTiempoReal />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RutaProtegida />}>
          <Route index element={<DashboardPage />} />
          <Route path="/calendario" element={<CalendarioPage />} />
          <Route path="/clientes" element={<ClientesPage />} />
          <Route path="/clientes/:id" element={<ClienteDetallePage />} />
          <Route path="/creditos" element={<CreditosPage />} />
          <Route path="/creditos/:id" element={<CreditoDetallePage />} />
          <Route path="/abonos" element={<AbonosPage />} />
          <Route path="/reportes" element={<ReportesPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}

export default App;
