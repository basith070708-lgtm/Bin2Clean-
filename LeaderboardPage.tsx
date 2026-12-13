import { Award, Medal, Trophy } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import type { LeaderboardEntry, User } from '../types.ts';

interface LeaderboardPageProps {
  currentUser: User;
}

export const LeaderboardPage: React.FC<LeaderboardPageProps> = ({ currentUser }) => {
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'all'>('all');
  const [top10, setTop10] = useState<LeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<LeaderboardEntry | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ top10: LeaderboardEntry[]; currentUserRank: LeaderboardEntry | null }>(
      `/api/leaderboard?period=${period}`
    )
      .then((res) => {
        setTop10(res.top10);
        setMyRank(res.currentUserRank);
      })
      .finally(() => setLoading(false));
  }, [period]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Citizen Eco Leaderboard</h1>
          <p className="text-sm text-slate-600 mt-1">
            Dynamic Top 10 rankings updated automatically from admin-approved garbage report XP.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'all', label: 'All-Time' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                period === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {myRank && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#14532D] text-white flex items-center justify-center font-mono font-bold text-lg tabular-nums">
              #{myRank.period_rank}
            </div>
            <div>
              <div className="text-xs font-semibold text-[#14532D]">Your Current Standing ({period === 'all' ? 'All-Time' : period})</div>
              <div className="text-base font-bold text-slate-900">
                {myRank.name} · {myRank.neighborhood}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-6 text-sm font-mono tabular-nums">
            <div>
              <span className="text-xs text-slate-500 block font-sans">Period XP</span>
              <span className="font-bold text-[#14532D]">{myRank.period_xp} XP</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block font-sans">Approved</span>
              <span className="font-bold text-slate-900">{myRank.approved_count}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block font-sans">Badges</span>
              <span className="font-bold text-slate-900">{myRank.badge_count}</span>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading rankings...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                  <th className="py-3 px-5">Rank</th>
                  <th className="py-3 px-5">Citizen</th>
                  <th className="py-3 px-5">District</th>
                  <th className="py-3 px-5 text-right">Approved Reports</th>
                  <th className="py-3 px-5 text-right">Badges</th>
                  <th className="py-3 px-5 text-right">XP Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {top10.map((entry) => {
                  const isMe = entry.user_id === currentUser.id;
                  return (
                    <tr
                      key={entry.user_id}
                      className={isMe ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-3.5 px-5 font-mono tabular-nums font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          {entry.period_rank === 1 && <Trophy className="w-4 h-4 text-amber-500" />}
                          {entry.period_rank === 2 && <Medal className="w-4 h-4 text-slate-500" />}
                          {entry.period_rank === 3 && <Medal className="w-4 h-4 text-amber-700" />}
                          <span>#{entry.period_rank}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          {entry.avatar_url ? (
                            <img
                              src={entry.avatar_url}
                              alt={entry.name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover border border-slate-200"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-700">
                              {entry.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900">
                              {entry.name} {isMe ? ' (You)' : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-600">{entry.neighborhood}</td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs text-slate-800">
                        {entry.approved_count}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs text-slate-800">
                        <span className="inline-flex items-center gap-1">
                          <Award className="w-3.5 h-3.5 text-[#14532D]" />
                          {entry.badge_count}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-sm font-bold text-[#14532D]">
                        {entry.period_xp} XP
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
