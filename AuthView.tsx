import { ArrowRight, Leaf, Lock, ShieldCheck, Truck, UserPlus } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../api/client.ts';
import type { User } from '../types.ts';

interface AuthViewProps {
  onAuthenticated: (user: User) => void;
}

type AuthTab = 'login' | 'register' | 'admin-claim';

export const AuthView: React.FC<AuthViewProps> = ({ onAuthenticated }) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [adminExists, setAdminExists] = useState(true);
  const [passcodeConfigured, setPasscodeConfigured] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [neighborhood, setNeighborhood] = useState('Anna Nagar, Madurai');
  const [role, setRole] = useState<'citizen' | 'authority'>('citizen');
  const [adminPasscode, setAdminPasscode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ adminExists: boolean; adminPasscodeConfigured: boolean }>('/api/auth/status')
      .then((res) => {
        setAdminExists(res.adminExists);
        setPasscodeConfigured(res.adminPasscodeConfigured);
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: { name, email, password, role, neighborhood },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/claim-admin', {
        method: 'POST',
        body: { name, email, password, adminPasscode },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLaunch = async (demoRole: 'citizen' | 'authority') => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/demo', {
        method: 'POST',
        body: { role: demoRole },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo launch failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F5] grid lg:grid-cols-12">
      {/* Left Form Column */}
      <div className="lg:col-span-5 flex flex-col justify-between bg-white border-r border-slate-200 px-6 py-8 sm:px-12 sm:py-10">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#14532D] flex items-center justify-center text-white">
              <Leaf className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">Bin2Clean</span>
          </div>

          <div className="mt-8">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Smart Waste Intelligence &amp; Civic Sustainability
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Report street waste with AI vision sorting, track IoT smart dustbin capacities, and coordinate municipal cleanup operations.
            </p>
          </div>

          {/* Interactive Tab Controls */}
          <div className="mt-6 flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError('');
              }}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError('');
              }}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
            {(!adminExists || passcodeConfigured) && (
              <button
                type="button"
                onClick={() => {
                  setTab('admin-claim');
                  setError('');
                }}
                className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  tab === 'admin-claim' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin Setup
              </button>
            )}
          </div>

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D] focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D] focus:border-transparent"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span>{loading ? 'Signing in...' : 'Sign In to Platform'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@example.com"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'citizen' | 'authority')}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  >
                    <option value="citizen">Citizen</option>
                    <option value="authority">Waste Authority</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">District / Zone</label>
                  <input
                    type="text"
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min 6 chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                <span>{loading ? 'Creating account...' : 'Create Account'}</span>
              </button>
            </form>
          )}

          {tab === 'admin-claim' && (
            <form onSubmit={handleClaimAdmin} className="mt-5 space-y-3.5">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                {passcodeConfigured
                  ? 'Server ADMIN_PASSCODE is active. Enter it below to provision an administrator account.'
                  : 'First-run setup: claim the primary Administrator account for Bin2Clean. This locks automatically after setup.'}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Operations Admin"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@bin2clean.org"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min 6 chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              {passcodeConfigured && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Passcode</label>
                  <input
                    type="password"
                    required
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Lock className="w-4 h-4" />
                <span>{loading ? 'Provisioning...' : 'Claim Administrator Access'}</span>
              </button>
            </form>
          )}

          {/* Demo Sandbox Launch */}
          <div className="mt-7 pt-6 border-t border-slate-200">
            <p className="text-xs font-semibold text-slate-500 mb-3">
              Explore Live Demo Workspaces
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLaunch('citizen')}
                className="py-2.5 px-3.5 border border-slate-200 hover:border-[#14532D] hover:bg-emerald-50/40 rounded-lg text-left transition-colors flex items-center gap-2.5"
              >
                <ShieldCheck className="w-4 h-4 text-[#14532D] shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Demo Citizen</div>
                  <div className="text-[11px] text-slate-500">Kavya Murugan · Anna Nagar, Madurai</div>
                </div>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLaunch('authority')}
                className="py-2.5 px-3.5 border border-slate-200 hover:border-[#14532D] hover:bg-emerald-50/40 rounded-lg text-left transition-colors flex items-center gap-2.5"
              >
                <Truck className="w-4 h-4 text-[#14532D] shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Demo Authority</div>
                  <div className="text-[11px] text-slate-500">Selvi Natarajan · Madurai Fleet Ops</div>
                </div>
              </button>
            </div>
          </div>
        </div>

        <p className="mt-8 text-xs text-slate-400">
          Bin2Clean Environmental Platform · SQLite Persisted · OpenStreetMap &amp; IoT Telemetry
        </p>
      </div>

      {/* Right Visual Column */}
      <div className="hidden lg:block lg:col-span-7 relative overflow-hidden bg-slate-900">
        <img
          src="/src/assets/images/hero_smart_city_sustainability_1796289226160.jpg"
          alt="Bin2Clean smart city solar waste sorting stations in a sunlit urban plaza"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10 max-w-2xl text-white">
          <div className="flex items-center gap-2 text-xs text-emerald-200 font-medium mb-3">
            <span>AI Waste Classification</span>
            <span aria-hidden="true">·</span>
            <span>IoT Smart Dustbins</span>
            <span aria-hidden="true">·</span>
            <span>Verified Civic Rewards</span>
          </div>
          <h2 className="text-3xl font-bold tracking-tight [text-wrap:balance]">
            Closing the loop between citizen street reports and municipal dispatch.
          </h2>
          <p className="mt-3 text-sm text-slate-200 leading-relaxed max-w-xl">
            Every photo submission is geo-tagged, classified across six material streams, verified by operations administrators, and routed directly to waste collection crews.
          </p>
        </div>
      </div>
    </div>
  );
};
