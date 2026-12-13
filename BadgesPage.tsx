import { CheckCircle2, Lock } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import { BadgeArt } from '../components/BadgeArt.tsx';
import type { Badge } from '../types.ts';

export const BadgesPage: React.FC = () => {
  const [badges, setBadges] = useState<Badge[]>([]);
  const [approvedReports, setApprovedReports] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ badges: Badge[]; approved_reports: number }>('/api/badges')
      .then((res) => {
        setBadges(res.badges);
        setApprovedReports(res.approved_reports);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Achievement Badges</h1>
          <p className="text-sm text-slate-600 mt-1">
            Badges unlock automatically as your verified garbage reports reach each milestone.
          </p>
        </div>
        <div className="flex items-center gap-6 shrink-0">
          <div>
            <div className="text-xs text-slate-500">Unlocked</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#14532D]">
              {unlockedCount} / {badges.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Approved Reports</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">{approvedReports}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {badges.map((badge) => (
          <div
            key={badge.id}
            className={`bg-white border rounded-xl p-6 flex flex-col justify-between transition-colors ${
              badge.unlocked ? 'border-emerald-300' : 'border-slate-200'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <BadgeArt iconKey={badge.icon_key} unlocked={badge.unlocked} tier={badge.tier} size={60} />
                <div className="text-right">
                  {badge.unlocked ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Unlocked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                      <Lock className="w-3.5 h-3.5" />
                      Locked
                    </span>
                  )}
                  <div className="text-[11px] text-slate-400 mt-1">{badge.tier} Tier</div>
                </div>
              </div>

              <h2 className="text-lg font-bold text-slate-900 mt-4">{badge.name}</h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{badge.description}</p>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-600">Milestone Progress</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {Math.min(badge.current_approved_reports, badge.required_approved_reports)} / {badge.required_approved_reports}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${badge.unlocked ? 'bg-[#16A34A]' : 'bg-slate-400'}`}
                  style={{ width: `${badge.progress_pct}%` }}
                />
              </div>
              {badge.unlocked && badge.unlocked_at && (
                <div className="mt-2 text-[11px] text-emerald-700 font-mono">
                  Earned on {new Date(badge.unlocked_at + 'Z').toLocaleDateString()}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
