import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { IconEye, IconEyeOff, IconShield } from '../components/Icons';
import { useAuth } from '../hooks/useAuth';
import { btnAcento, inputClass, labelClass } from '../lib/ui';

export function LoginPage() {
  const { usuario, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@abonos.co');
  const [password, setPassword] = useState('Admin123*');
  const [mostrarPass, setMostrarPass] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  if (usuario) return <Navigate to="/" replace />;

  async function manejarEnvio(evento: FormEvent) {
    evento.preventDefault();
    setError('');
    setCargando(true);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-white shadow-lg shadow-indigo-500/25">
            <IconShield className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Sistema de Abonos
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Gestión inteligente de cartera, pagos y línea de tiempo · COP
          </p>
        </div>

        <form
          onSubmit={manejarEnvio}
          className="rounded-2xl border border-white/10 bg-white p-5 shadow-2xl sm:p-7"
        >
          <div className="mb-4">
            <label className={labelClass} htmlFor="email">
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              required
              className={inputClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div className="mb-5">
            <label className={labelClass} htmlFor="password">
              Contraseña
            </label>
            <div className="relative">
              <input
                id="password"
                type={mostrarPass ? 'text' : 'password'}
                required
                className={`${inputClass} pr-11`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setMostrarPass((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Mostrar u ocultar contraseña"
              >
                {mostrarPass ? <IconEyeOff className="h-4 w-4" /> : <IconEye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
              {error}
            </p>
          )}

          <button type="submit" className={`${btnAcento} w-full`} disabled={cargando}>
            {cargando ? 'Ingresando…' : 'Iniciar sesión'}
          </button>
        </form>

        <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 text-xs text-slate-300 backdrop-blur">
          <p className="font-semibold text-white">Acceso rápido de prueba</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('admin@abonos.co');
                setPassword('Admin123*');
              }}
              className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-left transition hover:bg-white/15"
            >
              <p className="font-semibold text-white">Administrador</p>
              <p className="truncate font-mono text-[10px] text-slate-300">admin@abonos.co</p>
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('cobrador@abonos.co');
                setPassword('Cobrador123*');
              }}
              className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-left transition hover:bg-white/15"
            >
              <p className="font-semibold text-white">Cobrador</p>
              <p className="truncate font-mono text-[10px] text-slate-300">cobrador@abonos.co</p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
