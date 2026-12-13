import { ArrowRight, Award, Camera, CheckCircle2, MapPin, Recycle, Trophy } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import { DustbinStatusLabel, ReportStatusLabel } from '../components/StatusText.tsx';
import type { Dustbin, GarbageReport, NotificationItem, ScorecardResponse } from '../types.ts';

interface CitizenDashboardProps {
  onNavigate: (page: string) => void;
}

export const CitizenDashboard: React.FC<CitizenDashboardProps> = ({ onNavigate }) => {
  const [scorecard, setScorecard] = useState<ScorecardResponse | null>(null);
  const [reports, setReports] = useState<GarbageReport[]>([]);
  const [dustbins, setDustbins] = useState<Dustbin[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<ScorecardResponse>('/api/citizen/scorecard'),
      apiRequest<{ reports: GarbageReport[] }>('/api/reports'),
      apiRequest<{ dustbins: Dustbin[] }>('/api/dustbins?lat=9.9252&lng=78.1198'),
      apiRequest<{ notifications: NotificationItem[] }>('/api/notifications'),
    ])
      .then(([sc, rep, bin, notif]) => {
        setScorecard(sc);
        setReports(rep.reports);
        setDustbins(bin.dustbins);
        setNotifications(notif.notifications);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !scorecard) {
    return (
      <div className="p-6 rounded-xl bg-white border border-red-200 text-sm text-red-700">
        {error || 'Unable to load citizen dashboard.'}
      </div>
    );
  }

  const { stats, estimated_impact, next_badge } = scorecard;
  const monthlyPct = Math.min(100, Math.round((stats.monthly_xp / Math.max(1, stats.monthly_xp_goal)) * 100));

  return (
    <div className="space-y-6">
      {/* Primary Action Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500 font-medium">
            <span>{scorecard.user.neighborhood}</span>
            <span aria-hidden="true"> · </span>
            <span>Citizen Workspace</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Welcome back, {scorecard.user.name}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Submit geo-tagged waste photos, run AI material sorting, and track your civic sustainability rank.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('scorecard')}
            className="py-2.5 px-4 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            View Scorecard
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="py-2.5 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            <span>Report Garbage</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Earned XP</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">{stats.total_xp}</span>
            <span className="text-xs text-emerald-700 font-medium">+{stats.monthly_xp} this mo</span>
          </div>
          <div className="mt-3 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-[#16A34A] rounded-full" style={{ width: `${monthlyPct}%` }} />
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
            {stats.monthly_xp} / {stats.monthly_xp_goal} monthly XP goal
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Verified Reports</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">{stats.verified_reports}</span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">{stats.total_reports} submitted</span>
          </div>
          <div className="mt-3 text-xs text-slate-600 flex items-center gap-2">
            <span>{stats.pending_reports} pending</span>
            <span aria-hidden="true">·</span>
            <span>{stats.resolved_reports} resolved</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Achievement Badges</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">{stats.badges_unlocked} / 6</span>
            <Award className="w-5 h-5 text-[#14532D]" />
          </div>
          <div className="mt-3 text-xs text-slate-600 truncate">
            {next_badge
              ? `Next: ${next_badge.name} (${next_badge.required_approved_reports} reports)`
              : 'All core badges unlocked'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Leaderboard Rank</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {stats.leaderboard_rank ? `#${stats.leaderboard_rank}` : '—'}
            </span>
            <Trophy className="w-5 h-5 text-amber-600" />
          </div>
          <div className="mt-3 text-xs text-slate-600">
            Out of {stats.total_citizens} active citizens · Est. {estimated_impact.estimated_co2_saved_kg} kg CO2e
          </div>
        </div>
      </div>

      {/* Main Split Content: Recent Reports + Nearby Smart Dustbins & Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Your Recent Garbage Reports</h2>
              <p className="text-xs text-slate-500 mt-0.5">Real-time verification status and XP credits</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="text-xs font-semibold text-[#14532D] hover:underline flex items-center gap-1 whitespace-nowrap"
            >
              <span>New Report</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {reports.length === 0 ? (
            <div className="p-8 text-center">
              <Recycle className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900">No reports submitted yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Upload your first street waste photo to earn XP and unlock the First Report badge.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('report')}
                className="mt-4 py-2 px-4 bg-[#14532D] text-white text-xs font-semibold rounded-lg"
              >
                Submit First Report
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                    <th className="py-2.5 px-4">Report</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Location</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">XP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {reports.slice(0, 6).map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={r.image_url}
                            alt={r.category_name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                          <div>
                            <div className="font-mono text-xs font-semibold text-slate-900">#{r.id}</div>
                            <div className="text-xs text-slate-500 font-mono">
                              {new Date(r.created_at + 'Z').toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs font-semibold text-slate-900">{r.category_name}</div>
                        {r.ai_predicted_category && (
                          <div className="text-[11px] text-slate-500">
                            AI: {r.ai_predicted_category}
                            {r.ai_confidence !== null ? ` (${Math.round(r.ai_confidence * 100)}%)` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 max-w-[210px]">
                        <div className="text-xs text-slate-800 truncate">{r.location_description}</div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <ReportStatusLabel status={r.status} />
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {r.xp_awarded > 0 ? `+${r.xp_awarded}` : '0'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-6">
          {/* Nearby Smart Dustbins */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">Nearby Smart Dustbins</h2>
              <button
                type="button"
                onClick={() => onNavigate('dustbins')}
                className="text-xs font-semibold text-[#14532D] hover:underline"
              >
                Live Map
              </button>
            </div>
            <div className="space-y-3.5">
              {dustbins.slice(0, 4).map((b) => (
                <div key={b.id} className="pb-3 border-b border-slate-100 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 truncate pr-2">
                      {b.bin_code} · {b.name}
                    </span>
                    <DustbinStatusLabel status={b.status} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {b.zone}
                      {b.distance_km !== null && b.distance_km !== undefined ? ` · ${b.distance_km} km` : ''}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-700">{b.fill_level}%</span>
                  </div>
                  <div className="mt-1.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        b.status === 'Full'
                          ? 'bg-red-600'
                          : b.status === 'Half Full'
                            ? 'bg-amber-500'
                            : 'bg-[#16A34A]'
                      }`}
                      style={{ width: `${b.fill_level}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Notifications */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-slate-900">Recent Alerts</h2>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="text-xs font-semibold text-[#14532D] hover:underline"
              >
                View All
              </button>
            </div>
            <div className="space-y-3">
              {notifications.slice(0, 4).map((n) => (
                <div key={n.id} className="text-xs pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                    <span className="truncate">{n.title}</span>
                  </div>
                  <p className="text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
