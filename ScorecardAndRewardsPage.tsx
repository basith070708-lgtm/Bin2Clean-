import type { ChartConfiguration } from 'chart.js';
import { Award, CheckCircle2, Info, ShieldCheck, Trophy } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import { ChartCanvas } from '../components/ChartCanvas.tsx';
import type { RewardRecord, ScorecardResponse } from '../types.ts';

export const ScorecardAndRewardsPage: React.FC = () => {
  const [scorecard, setScorecard] = useState<ScorecardResponse | null>(null);
  const [rewards, setRewards] = useState<RewardRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<ScorecardResponse>('/api/citizen/scorecard'),
      apiRequest<{ rewards: RewardRecord[] }>('/api/rewards'),
    ])
      .then(([sc, rw]) => {
        setScorecard(sc);
        setRewards(rw.rewards);
      })
      .finally(() => setLoading(false));
  }, []);

  const chartConfig = useMemo<ChartConfiguration>(() => {
    const series = scorecard?.monthly_contributions || [];
    return {
      type: 'bar',
      data: {
        labels: series.length > 0 ? series.map((m) => m.month) : ['Current'],
        datasets: [
          {
            label: 'Approved Reports',
            data: series.length > 0 ? series.map((m) => m.approved) : [0],
            backgroundColor: '#14532D',
            borderRadius: 6,
          },
          {
            label: 'Total Submitted',
            data: series.length > 0 ? series.map((m) => m.submitted) : [0],
            backgroundColor: '#86EFAC',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', align: 'end' },
        },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
      },
    };
  }, [scorecard]);

  if (loading || !scorecard) {
    return <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  const { stats, estimated_impact, next_badge } = scorecard;
  const approvalRate =
    stats.total_reports > 0 ? Math.round((stats.verified_reports / stats.total_reports) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Personal Eco Scorecard &amp; XP Ledger</h1>
        <p className="text-sm text-slate-600 mt-1">
          Verified citizen metrics, monthly reporting cadence, estimated sustainability impact, and duplicate-protected XP rewards.
        </p>
      </div>

      {/* Scorecard Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Total XP', value: stats.total_xp },
          { label: 'Submitted', value: stats.total_reports },
          { label: 'Approved', value: stats.approved_reports },
          { label: 'Resolved', value: stats.resolved_reports },
          { label: 'Pending', value: stats.pending_reports },
          { label: 'Rejected', value: stats.rejected_reports },
          { label: 'Badges', value: `${stats.badges_unlocked}/6` },
        ].map((item) => (
          <div key={item.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-medium text-slate-500">{item.label}</div>
            <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">{item.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Monthly Contributions Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Monthly Contribution History</h2>
              <p className="text-xs text-slate-500">Submitted vs. admin-approved reports per month</p>
            </div>
            <div className="text-xs font-mono tabular-nums font-semibold text-[#14532D]">
              {approvalRate}% approval rate
            </div>
          </div>
          <ChartCanvas config={chartConfig} height={250} ariaLabel="Monthly citizen contributions bar chart" />
        </div>

        {/* Estimated Impact & Rank Progress */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Estimated Environmental Impact</h2>
              <span className="text-[11px] font-medium text-slate-500">Model Estimate</span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                <div className="text-xs text-emerald-900 font-medium">Est. CO2e Avoided</div>
                <div className="text-2xl font-bold text-[#14532D] font-mono tabular-nums mt-1">
                  {estimated_impact.estimated_co2_saved_kg} kg
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
                <div className="text-xs text-emerald-900 font-medium">Est. Waste Diverted</div>
                <div className="text-2xl font-bold text-[#14532D] font-mono tabular-nums mt-1">
                  {estimated_impact.estimated_waste_diverted_kg} kg
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>{estimated_impact.methodology_note}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Trophy className="w-4 h-4 text-amber-600" />
                <span>Leaderboard Rank: {stats.leaderboard_rank ? `#${stats.leaderboard_rank}` : 'Unranked'}</span>
              </div>
              <span className="text-xs text-slate-500">of {stats.total_citizens} citizens</span>
            </div>
            {next_badge && (
              <div>
                <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#14532D]" />
                    Next Badge: {next_badge.name}
                  </span>
                  <span className="font-mono tabular-nums">
                    {stats.verified_reports} / {next_badge.required_approved_reports} approved
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#14532D] rounded-full"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((stats.verified_reports / Math.max(1, next_badge.required_approved_reports)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* XP Reward History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">XP Reward History</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Points are credited once per approved report; database constraints block duplicate awards.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="w-4 h-4" />
            Duplicate-Protected
          </span>
        </div>

        {rewards.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No XP rewards earned yet. Once an administrator approves your garbage report, XP credits appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Reason</th>
                  <th className="py-2.5 px-4">Location</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4 text-right">Points Credited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rewards.map((rw) => (
                  <tr key={rw.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500">
                      {new Date(rw.created_at + 'Z').toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-900 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                      <span>{rw.reason}</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{rw.location_description || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{rw.category_name || '—'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-bold text-[#14532D]">
                      +{rw.points} XP
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
