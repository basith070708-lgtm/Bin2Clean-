import { CheckCircle2, Eye, Plus, Trash2, X, XCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import { DustbinStatusLabel, ReportStatusLabel } from '../components/StatusText.tsx';
import type { Badge, Dustbin, GarbageReport, User, WasteCategory } from '../types.ts';

interface AdminOverview {
  kpis: {
    total_citizens: number;
    total_reports: number;
    pending_reports: number;
    approved_reports: number;
    rejected_reports: number;
    resolved_reports: number;
    total_xp_distributed: number;
    active_dustbins: number;
    full_dustbins: number;
  };
}

export const AdminDashboard: React.FC = () => {
  const [subTab, setSubTab] = useState<'reports' | 'citizens' | 'dustbins' | 'config'>('reports');
  const [overview, setOverview] = useState<AdminOverview['kpis'] | null>(null);
  const [reports, setReports] = useState<GarbageReport[]>([]);
  const [citizens, setCitizens] = useState<Array<User & { total_reports: number; approved_reports: number; badge_count: number }>>([]);
  const [dustbins, setDustbins] = useState<Dustbin[]>([]);
  const [categories, setCategories] = useState<WasteCategory[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Approved' | 'Rejected' | 'Resolved'>('ALL');
  const [selectedReport, setSelectedReport] = useState<GarbageReport | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  // Add dustbin form
  const [newBinCode, setNewBinCode] = useState('');
  const [newBinName, setNewBinName] = useState('');
  const [newBinZone, setNewBinZone] = useState('Anna Nagar');
  const [newBinLat, setNewBinLat] = useState(9.9252);
  const [newBinLng, setNewBinLng] = useState(78.1198);

  const loadAll = async () => {
    const [ov, rep, cit, bin, cat, bdg] = await Promise.all([
      apiRequest<AdminOverview>('/api/admin/overview'),
      apiRequest<{ reports: GarbageReport[] }>('/api/reports'),
      apiRequest<{ users: Array<User & { total_reports: number; approved_reports: number; badge_count: number }> }>('/api/admin/citizens'),
      apiRequest<{ dustbins: Dustbin[] }>('/api/dustbins'),
      apiRequest<{ categories: WasteCategory[] }>('/api/categories'),
      apiRequest<{ badges: Badge[] }>('/api/badges'),
    ]);
    setOverview(ov.kpis);
    setReports(rep.reports);
    setCitizens(cit.users);
    setDustbins(bin.dustbins);
    setCategories(cat.categories);
    setBadges(bdg.badges);
  };

  useEffect(() => {
    loadAll().catch((e) => setActionError(e instanceof Error ? e.message : 'Failed to load admin console.'));
  }, []);

  const handleReview = async (reportId: number, decision: 'Approved' | 'Rejected') => {
    setActionError('');
    setActionMessage('');
    try {
      const res = await apiRequest<{
        xpCredited: number;
        duplicateRewardPrevented: boolean;
        unlockedBadges: Array<{ name: string }>;
      }>(`/api/admin/reports/${reportId}/review`, {
        method: 'POST',
        body: { decision, review_notes: reviewNotes },
      });

      const badgeText =
        res.unlockedBadges.length > 0
          ? ` Unlocked badges: ${res.unlockedBadges.map((b) => b.name).join(', ')}.`
          : '';
      const dupText = res.duplicateRewardPrevented ? ' (Duplicate XP award prevented).' : '';
      setActionMessage(
        `Report #${reportId} marked ${decision}. +${res.xpCredited} XP credited.${badgeText}${dupText}`
      );
      setSelectedReport(null);
      setReviewNotes('');
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Review action failed.');
    }
  };

  const handleAddDustbin = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    try {
      await apiRequest('/api/admin/dustbins', {
        method: 'POST',
        body: {
          bin_code: newBinCode,
          name: newBinName,
          zone: newBinZone,
          latitude: Number(newBinLat),
          longitude: Number(newBinLng),
          fill_level: 10,
        },
      });
      setNewBinCode('');
      setNewBinName('');
      setActionMessage('New smart dustbin registered in fleet.');
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create dustbin.');
    }
  };

  const handleDeleteDustbin = async (id: number) => {
    await apiRequest(`/api/admin/dustbins/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleUpdateCategoryXp = async (cat: WasteCategory, newXp: number, newCo2: number) => {
    await apiRequest(`/api/admin/categories/${cat.id}`, {
      method: 'PATCH',
      body: { base_xp: newXp, estimated_co2_kg_per_report: newCo2 },
    });
    setActionMessage(`Updated ${cat.name} XP & environmental conversion parameters.`);
    await loadAll();
  };

  const filteredReports = reports.filter((r) => (statusFilter === 'ALL' ? true : r.status === statusFilter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Administrator Operations Console</h1>
          <p className="text-sm text-slate-600 mt-1">
            Review citizen reports, manage automatic XP &amp; badge awards, administer smart dustbins, and configure sustainability factors.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              { id: 'reports', label: 'Reports Queue' },
              { id: 'citizens', label: 'Users & Citizens' },
              { id: 'dustbins', label: 'Dustbins CRUD' },
              { id: 'config', label: 'XP & Badges' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                subTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 8 Admin KPIs */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            { label: 'Citizens', value: overview.total_citizens },
            { label: 'Total Reports', value: overview.total_reports },
            { label: 'Pending', value: overview.pending_reports },
            { label: 'Approved', value: overview.approved_reports },
            { label: 'Rejected', value: overview.rejected_reports },
            { label: 'Resolved', value: overview.resolved_reports },
            { label: 'XP Distributed', value: overview.total_xp_distributed },
            { label: 'Active Bins', value: overview.active_dustbins },
          ].map((k) => (
            <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{k.value}</div>
            </div>
          ))}
        </div>
      )}

      {actionMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
          {actionMessage}
        </div>
      )}
      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
          {actionError}
        </div>
      )}

      {/* SUBTAB 1: REPORTS QUEUE */}
      {subTab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">Garbage Reports Moderation Queue</h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['ALL', 'Pending', 'Approved', 'Rejected', 'Resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                    statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-4">Photo &amp; ID</th>
                  <th className="py-2.5 px-4">Citizen</th>
                  <th className="py-2.5 px-4">Category / AI</th>
                  <th className="py-2.5 px-4">Location</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredReports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={r.image_url}
                          alt={`Report ${r.id}`}
                          referrerPolicy="no-referrer"
                          className="w-12 h-10 rounded-lg object-cover border border-slate-200"
                        />
                        <span className="font-mono font-bold text-slate-900">#{r.id}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{r.reporter_name}</div>
                      <div className="text-slate-500">{r.reporter_neighborhood}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{r.category_name}</div>
                      <div className="text-slate-500">
                        {r.ai_predicted_category ? `AI: ${r.ai_predicted_category}` : 'Manual entry'}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-[200px]">
                      <div className="text-slate-800 truncate">{r.location_description}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <ReportStatusLabel status={r.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedReport(r);
                            setReviewNotes(r.review_notes || '');
                          }}
                          className="py-1.5 px-2.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-md font-semibold text-slate-700 inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                        {r.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReview(r.id, 'Approved')}
                              className="py-1.5 px-2.5 bg-[#14532D] hover:bg-[#166534] text-white rounded-md font-semibold inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReview(r.id, 'Rejected')}
                              className="py-1.5 px-2.5 bg-red-600 hover:bg-red-700 text-white rounded-md font-semibold inline-flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 2: CITIZENS DIRECTORY */}
      {subTab === 'citizens' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Registered Platform Users ({citizens.length})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">District</th>
                  <th className="py-2.5 px-4 text-right">Reports</th>
                  <th className="py-2.5 px-4 text-right">Approved</th>
                  <th className="py-2.5 px-4 text-right">Badges</th>
                  <th className="py-2.5 px-4 text-right">Total XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {citizens.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{u.name}</div>
                      <div className="text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 capitalize font-medium text-slate-700">{u.role}</td>
                    <td className="py-3 px-4 text-slate-600">{u.neighborhood}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{u.total_reports}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{u.approved_reports}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{u.badge_count}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#14532D]">
                      {u.total_xp} XP
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: DUSTBINS CRUD */}
      {subTab === 'dustbins' && (
        <div className="space-y-6">
          <form onSubmit={handleAddDustbin} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Register New Smart Dustbin</h2>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bin Code</label>
                <input
                  type="text"
                  required
                  value={newBinCode}
                  onChange={(e) => setNewBinCode(e.target.value)}
                  placeholder="BIN-109"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Station Name</label>
                <input
                  type="text"
                  required
                  value={newBinName}
                  onChange={(e) => setNewBinName(e.target.value)}
                  placeholder="South Gate Solar Bin"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Zone</label>
                <input
                  type="text"
                  required
                  value={newBinZone}
                  onChange={(e) => setNewBinZone(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GPS Lat / Lng</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="any"
                    value={newBinLat}
                    onChange={(e) => setNewBinLat(Number(e.target.value))}
                    className="w-1/2 px-2 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    step="any"
                    value={newBinLng}
                    onChange={(e) => setNewBinLng(Number(e.target.value))}
                    className="w-1/2 px-2 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="py-2 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Dustbin</span>
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-4">Name &amp; Zone</th>
                  <th className="py-2.5 px-4">Fill</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {dustbins.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{b.bin_code}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{b.name}</div>
                      <div className="text-slate-500">{b.zone}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">{b.fill_level}%</td>
                    <td className="py-3 px-4">
                      <DustbinStatusLabel status={b.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteDustbin(b.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-md"
                        aria-label={`Delete ${b.bin_code}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 4: XP & BADGES CONFIG */}
      {subTab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Configurable Waste Category XP &amp; Impact Factors</h2>
            <div className="space-y-3">
              {categories.map((cat) => (
                <CategoryConfigRow key={cat.id} cat={cat} onSave={handleUpdateCategoryXp} />
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Achievement Badge Thresholds</h2>
            <div className="divide-y divide-slate-100">
              {badges.map((b) => (
                <div key={b.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{b.name}</div>
                    <div className="text-slate-500">{b.tier} Tier · {b.description}</div>
                  </div>
                  <div className="font-mono tabular-nums font-bold text-[#14532D] whitespace-nowrap pl-3">
                    {b.required_approved_reports} reports
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Report Inspection Modal */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Inspect Report #{selectedReport.id} · {selectedReport.category_name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <img
                src={selectedReport.image_url}
                alt="Submitted garbage"
                referrerPolicy="no-referrer"
                className="w-full h-64 object-cover rounded-xl border border-slate-200"
              />
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 block">Submitted By</span>
                  <span className="font-semibold text-slate-900">{selectedReport.reporter_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Coordinates</span>
                  <span className="font-mono text-slate-900">
                    {selectedReport.latitude.toFixed(5)}, {selectedReport.longitude.toFixed(5)}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 block">Location Description</span>
                  <span className="font-medium text-slate-900">{selectedReport.location_description}</span>
                </div>
                {selectedReport.ai_predicted_category && (
                  <div className="col-span-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="font-semibold text-slate-900">
                      AI Prediction: {selectedReport.ai_predicted_category}{' '}
                      {selectedReport.ai_confidence !== null
                        ? `(${Math.round(selectedReport.ai_confidence * 100)}%)`
                        : '(Demo Heuristic)'}
                    </div>
                    <div className="text-slate-600 mt-0.5">{selectedReport.ai_reasoning}</div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Moderator Review Notes</label>
                <input
                  type="text"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Optional verification note for citizen..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              {selectedReport.status === 'Pending' && (
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleReview(selectedReport.id, 'Rejected')}
                    className="py-2 px-4 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg"
                  >
                    Reject Report
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview(selectedReport.id, 'Approved')}
                    className="py-2 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg"
                  >
                    Approve &amp; Credit +{selectedReport.category_base_xp ?? 25} XP
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const CategoryConfigRow: React.FC<{
  cat: WasteCategory;
  onSave: (cat: WasteCategory, xp: number, co2: number) => void;
}> = ({ cat, onSave }) => {
  const [xp, setXp] = useState(cat.base_xp);
  const [co2, setCo2] = useState(cat.estimated_co2_kg_per_report);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 border-b border-slate-100 last:border-b-0">
      <div className="w-32 text-xs font-semibold text-slate-900">{cat.name}</div>
      <div className="flex items-center gap-2 text-xs">
        <label className="text-slate-500">XP:</label>
        <input
          type="number"
          value={xp}
          onChange={(e) => setXp(Number(e.target.value))}
          className="w-16 px-2 py-1 font-mono border border-slate-300 rounded"
        />
        <label className="text-slate-500 ml-2">Est. CO2 kg:</label>
        <input
          type="number"
          step="0.1"
          value={co2}
          onChange={(e) => setCo2(Number(e.target.value))}
          className="w-16 px-2 py-1 font-mono border border-slate-300 rounded"
        />
      </div>
      <button
        type="button"
        onClick={() => onSave(cat, xp, co2)}
        className="py-1 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded"
      >
        Save
      </button>
    </div>
  );
};
