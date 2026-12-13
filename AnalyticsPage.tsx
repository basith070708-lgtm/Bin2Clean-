import type { ChartConfiguration } from 'chart.js';
import { Info, Save } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import { ChartCanvas } from '../components/ChartCanvas.tsx';
import type { AnalyticsResponse, User } from '../types.ts';

interface AnalyticsPageProps {
  currentUser: User;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({ currentUser }) => {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [noteEdit, setNoteEdit] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const loadAnalytics = () => {
    apiRequest<AnalyticsResponse>('/api/analytics')
      .then((res) => {
        setData(res);
        setNoteEdit(res.estimatedImpact.methodology_note);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const dailyConfig = useMemo<ChartConfiguration>(() => {
    const rows = data?.dailyReports || [];
    return {
      type: 'line',
      data: {
        labels: rows.map((r) => r.day.slice(5)),
        datasets: [
          {
            label: 'Daily Reports',
            data: rows.map((r) => r.total),
            borderColor: '#14532D',
            backgroundColor: 'rgba(22, 163, 74, 0.14)',
            fill: true,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    };
  }, [data]);

  const monthlyConfig = useMemo<ChartConfiguration>(() => {
    const rows = data?.monthlyReports || [];
    return {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.month),
        datasets: [
          {
            label: 'Total Submitted',
            data: rows.map((r) => r.total),
            backgroundColor: '#86EFAC',
            borderRadius: 6,
          },
          {
            label: 'Verified (Approved/Resolved)',
            data: rows.map((r) => r.approved),
            backgroundColor: '#14532D',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    };
  }, [data]);

  const categoryConfig = useMemo<ChartConfiguration>(() => {
    const rows = data?.categoryDistribution || [];
    return {
      type: 'doughnut',
      data: {
        labels: rows.map((r) => r.name),
        datasets: [
          {
            data: rows.map((r) => r.report_count),
            backgroundColor: rows.map((r) => r.color_hex),
            borderWidth: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'right' } },
      },
    };
  }, [data]);

  const statusConfig = useMemo<ChartConfiguration>(() => {
    const rows = data?.statusBreakdown || [];
    const colorMap: Record<string, string> = {
      Approved: '#16A34A',
      Resolved: '#0D9488',
      Pending: '#D97706',
      Rejected: '#DC2626',
    };
    return {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.status),
        datasets: [
          {
            label: 'Reports',
            data: rows.map((r) => r.count),
            backgroundColor: rows.map((r) => colorMap[r.status] || '#64748B'),
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    };
  }, [data]);

  const handleSaveMethodology = async () => {
    setSavingNote(true);
    try {
      await apiRequest('/api/admin/config', {
        method: 'PATCH',
        body: { impact_methodology_note: noteEdit },
      });
      loadAnalytics();
    } finally {
      setSavingNote(false);
    }
  };

  if (loading || !data) {
    return <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Sustainability &amp; Operations Analytics</h1>
        <p className="text-sm text-slate-600 mt-1">
          Database-driven waste reporting cadence, category mix, dustbin telemetry averages, and estimated diversion metrics.
        </p>
      </div>

      {/* Estimated Environmental Impact Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Estimated Environmental Contribution (Planning Assumptions)
          </h2>
          <span className="text-xs font-medium text-slate-500">
            Derived from {data.estimatedImpact.verified_reports} verified reports
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200">
            <div className="text-xs font-medium text-emerald-900">Estimated CO2e Avoided</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#14532D] mt-1">
              {data.estimatedImpact.estimated_co2_saved_kg} kg
            </div>
          </div>
          <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200">
            <div className="text-xs font-medium text-emerald-900">Estimated Material Diverted</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#14532D] mt-1">
              {data.estimatedImpact.estimated_waste_diverted_kg} kg
            </div>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-600">Active District Coverage</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {data.citizenParticipation.length} zones
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5 text-xs text-slate-600 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
          <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <div className="flex-1 space-y-2">
            <p>{data.estimatedImpact.methodology_note}</p>
            {currentUser.role === 'admin' && (
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  value={noteEdit}
                  onChange={(e) => setNoteEdit(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                />
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={handleSaveMethodology}
                  className="px-3 py-1.5 bg-[#14532D] text-white text-xs font-semibold rounded-md flex items-center gap-1 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Assumption Note</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Daily Garbage Reports (Last 21 Days)</h3>
          <ChartCanvas config={dailyConfig} height={240} ariaLabel="Daily garbage reports line chart" />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Monthly Submission vs. Verification</h3>
          <ChartCanvas config={monthlyConfig} height={240} ariaLabel="Monthly garbage reports bar chart" />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Waste Category Distribution</h3>
          <ChartCanvas config={categoryConfig} height={240} ariaLabel="Waste category distribution doughnut chart" />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Approved vs. Rejected &amp; Pending Status</h3>
          <ChartCanvas config={statusConfig} height={240} ariaLabel="Report status breakdown bar chart" />
        </div>
      </div>

      {/* Participation & Dustbin Summary Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">Neighborhood Participation</h3>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                <th className="py-2.5 px-4">District</th>
                <th className="py-2.5 px-4 text-right">Citizens</th>
                <th className="py-2.5 px-4 text-right">Reports</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.citizenParticipation.map((row) => (
                <tr key={row.neighborhood}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{row.neighborhood}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">{row.citizens}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#14532D]">
                    {row.reports}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">Dustbin Capacity Statistics</h3>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                <th className="py-2.5 px-4">Status Tier</th>
                <th className="py-2.5 px-4 text-right">Active Units</th>
                <th className="py-2.5 px-4 text-right">Avg Fill Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.dustbinStatus.map((row) => (
                <tr key={row.status}>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{row.status}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{row.count}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#14532D]">
                    {row.avg_fill}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
