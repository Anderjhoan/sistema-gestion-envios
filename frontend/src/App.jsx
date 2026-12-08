import { useEffect, useState } from 'react';
import {
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { IconoSalir } from './components/Iconos';
import CambiarPasswordForm from './components/CambiarPasswordForm';
import Modal from './components/Modal';
import { isAdmin, estaAutenticado, getUsuario, logout } from './services/authService';
import { cargarTarifas } from './services/tarifasService';
import AuditoriaPage from './pages/AuditoriaPage';
import DashboardPage from './pages/DashboardPage';
import FacturacionPage from './pages/FacturacionPage';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import RastreoPage from './pages/RastreoPage';
import PaquetesPage from './pages/PaquetesPage';
import DespachosPage from './pages/DespachosPage';
import UsuariosPage from './pages/UsuariosPage';

function SoloAdmin({ children }) {
  return isAdmin() ? children : <Navigate to="/paquetes" replace />;
}

function BarraSuperior({ usuario, onLogout, onCambiarPassword }) {
  const admin = isAdmin();
  return (
    <header className="barra-superior">
      <div className="barra-izquierda">
        <div className="marca">Sistema de Envios</div>
        <nav className="navegacion">
          <NavLink to="/dashboard" className={({ isActive }) => isActive ? 'activo' : undefined}>Dashboard</NavLink>
          <NavLink to="/paquetes" className={({ isActive }) => isActive ? 'activo' : undefined}>Paquetes</NavLink>
          <NavLink to="/despachos" className={({ isActive }) => isActive ? 'activo' : undefined}>Despachos</NavLink>
          <NavLink to="/facturacion" className={({ isActive }) => isActive ? 'activo' : undefined}>Facturación</NavLink>
          {admin && <NavLink to="/usuarios" className={({ isActive }) => isActive ? 'activo' : undefined}>Usuarios</NavLink>}
          {admin && <NavLink to="/auditoria" className={({ isActive }) => isActive ? 'activo' : undefined}>Auditoría</NavLink>}
          <NavLink to="/rastreo" className={({ isActive }) => isActive ? 'activo' : undefined}>Rastreo</NavLink>
        </nav>
      </div>
      <div className="barra-derecha">
        <span className="usuario-nombre">{usuario.nombre_completo || usuario.usuario}</span>
        <span className={`rol-badge rol-${usuario.rol}`}>{usuario.rol}</span>
        <button type="button" className="boton-nav" onClick={onCambiarPassword}>
          Cambiar contraseña
        </button>
        <button type="button" className="boton-nav" onClick={onLogout}>
          <IconoSalir />
          Cerrar sesión
        </button>
      </div>
    </header>
  );
}

export default function App() {
  const [autenticado, setAutenticado] = useState(() => estaAutenticado());
  const [cambiarPassword, setCambiarPassword] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const usuario = getUsuario();

  useEffect(() => {
    if (autenticado) cargarTarifas();
  }, [autenticado]);

  function manejarLogin() {
    setAutenticado(true);
    if (location.pathname === '/login') {
      navigate('/dashboard', { replace: true });
    }
  }

  function manejarLogout() {
    logout();
    setAutenticado(false);
    navigate('/login', { replace: true });
  }

  if (!autenticado) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage onLogin={manejarLogin} />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/rastreo" element={<RastreoPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <div className="app-shell">
      <BarraSuperior
        usuario={usuario}
        onLogout={manejarLogout}
        onCambiarPassword={() => setCambiarPassword(true)}
      />
      <main className="contenido">
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/paquetes" element={<PaquetesPage />} />
          <Route path="/despachos" element={<DespachosPage />} />
          <Route path="/facturacion" element={<FacturacionPage />} />
          <Route
            path="/usuarios"
            element={
              <SoloAdmin>
                <UsuariosPage />
              </SoloAdmin>
            }
          />
          <Route
            path="/auditoria"
            element={
              <SoloAdmin>
                <AuditoriaPage />
              </SoloAdmin>
            }
          />
          <Route path="/login" element={<Navigate to="/dashboard" replace />} />
          <Route path="/rastreo" element={<RastreoPage />} />
          <Route path="*" element={<Navigate to="/paquetes" replace />} />
        </Routes>
      </main>
      {cambiarPassword && (
        <Modal titulo="Cambiar contraseña" onCerrar={() => setCambiarPassword(false)}>
          <CambiarPasswordForm onExito={() => setCambiarPassword(false)} onCancelar={() => setCambiarPassword(false)} />
        </Modal>
      )}
    </div>
  );
}
