import {
  Award,
  BarChart3,
  Bell,
  Camera,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Shield,
  Trash2,
  Trophy,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './api/client.ts';
import { AuthView } from './components/AuthView.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { AuthorityDashboard } from './pages/AuthorityDashboard.tsx';
import { BadgesPage } from './pages/BadgesPage.tsx';
import { CitizenDashboard } from './pages/CitizenDashboard.tsx';
import { DustbinsIoTPage } from './pages/DustbinsIoTPage.tsx';
import { LeaderboardPage } from './pages/LeaderboardPage.tsx';
import { ProfileNotificationsPage } from './pages/ProfileNotificationsPage.tsx';
import { ReportGarbagePage } from './pages/ReportGarbagePage.tsx';
import { ScorecardAndRewardsPage } from './pages/ScorecardAndRewardsPage.tsx';
import type { User } from './types.ts';

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<'citizen' | 'admin' | 'authority'>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'citizen-home', label: 'Citizen Home', icon: LayoutDashboard, roles: ['citizen'] },
  { id: 'admin-home', label: 'Admin Console', icon: Shield, roles: ['admin'] },
  { id: 'authority-home', label: 'Authority Dispatch', icon: Truck, roles: ['authority', 'admin'] },
  { id: 'report', label: 'Report Garbage', icon: Camera, roles: ['citizen', 'admin'] },
  { id: 'scorecard', label: 'Eco Scorecard & XP', icon: BarChart3, roles: ['citizen'] },
  { id: 'badges', label: 'Badges', icon: Award, roles: ['citizen'] },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy, roles: ['citizen', 'admin', 'authority'] },
  { id: 'dustbins', label: 'Smart Dustbins & Map', icon: Trash2, roles: ['citizen', 'admin', 'authority'] },
  { id: 'analytics', label: 'Impact Analytics', icon: BarChart3, roles: ['citizen', 'admin', 'authority'] },
  { id: 'profile', label: 'Profile & Alerts', icon: UserIcon, roles: ['citizen', 'admin', 'authority'] },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activePage, setActivePage] = useState<string>('citizen-home');
  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const refreshUnread = () => {
    if (!user) return;
    apiRequest<{ unreadCount: number }>('/api/notifications')
      .then((res) => setUnreadCount(res.unreadCount))
      .catch(() => {});
  };

  useEffect(() => {
    refreshUnread();
  }, [user, activePage]);

  const handleAuthenticated = (loggedInUser: User) => {
    setUser(loggedInUser);
    if (loggedInUser.role === 'admin') setActivePage('admin-home');
    else if (loggedInUser.role === 'authority') setActivePage('authority-home');
    else setActivePage('citizen-home');
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setUnreadCount(0);
  };

  if (!user) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentNavLabel = visibleNav.find((n) => n.id === activePage)?.label || 'Workspace';

  return (
    <div className="min-h-screen bg-[#F4F6F5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#14532D] flex items-center justify-center text-white">
            <Leaf className="w-4 h-4" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">Bin2Clean</span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-[#14532D] font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#14532D]' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center gap-3 mb-3">
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-emerald-100 text-[#14532D] flex items-center justify-center text-xs font-bold">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{user.name}</div>
              <div className="text-[11px] text-slate-500 capitalize truncate">{user.role}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-2 px-3 border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-lg flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-900">Bin2Clean</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                      activePage === item.id ? 'bg-emerald-50 text-[#14532D] font-semibold' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-2 px-3 border border-slate-200 text-xs font-semibold text-slate-700 rounded-lg"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-slate-900 truncate">
              <span className="text-slate-400 font-normal">Bin2Clean / </span>
              <span>{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setActivePage('profile')}
              className="relative p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
              aria-label="View notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#14532D] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            {user.role === 'citizen' && (
              <button
                type="button"
                onClick={() => setActivePage('report')}
                className="py-2 px-3.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
              >
                Report Garbage
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1400px] w-full mx-auto">
          {activePage === 'citizen-home' && <CitizenDashboard onNavigate={setActivePage} />}
          {activePage === 'admin-home' && <AdminDashboard />}
          {activePage === 'authority-home' && <AuthorityDashboard />}
          {activePage === 'report' && (
            <ReportGarbagePage
              onSuccess={() => setActivePage(user.role === 'admin' ? 'admin-home' : 'citizen-home')}
            />
          )}
          {activePage === 'scorecard' && <ScorecardAndRewardsPage />}
          {activePage === 'badges' && <BadgesPage />}
          {activePage === 'leaderboard' && <LeaderboardPage currentUser={user} />}
          {activePage === 'dustbins' && <DustbinsIoTPage currentUser={user} />}
          {activePage === 'analytics' && <AnalyticsPage currentUser={user} />}
          {activePage === 'profile' && (
            <ProfileNotificationsPage
              currentUser={user}
              onUserUpdated={(updated) => setUser(updated)}
              onNotificationsChanged={refreshUnread}
            />
          )}
        </main>
      </div>
    </div>
  );
}
