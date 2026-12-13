import { AlertTriangle, CheckCircle2, ClipboardList, MapPin, Truck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { DustbinStatusLabel, ReportStatusLabel } from '../components/StatusText.tsx';
import type { CollectionTask, Dustbin, GarbageReport } from '../types.ts';

export const AuthorityDashboard: React.FC = () => {
  const [reports, setReports] = useState<GarbageReport[]>([]);
  const [dustbins, setDustbins] = useState<Dustbin[]>([]);
  const [tasks, setTasks] = useState<CollectionTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState('');

  const loadData = async () => {
    try {
      const [repRes, binRes, taskRes] = await Promise.all([
        apiRequest<{ reports: GarbageReport[] }>('/api/reports'),
        apiRequest<{ dustbins: Dustbin[] }>('/api/dustbins'),
        apiRequest<{ tasks: CollectionTask[] }>('/api/authority/tasks'),
      ]);
      setReports(repRes.reports);
      setDustbins(binRes.dustbins);
      setTasks(taskRes.tasks);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleTaskStatus = async (taskId: number, status: 'In Progress' | 'Completed') => {
    await apiRequest(`/api/authority/tasks/${taskId}`, {
      method: 'PATCH',
      body: {
        task_status: status,
        resolution_notes: status === 'Completed' ? 'Cleared and verified by municipal crew.' : 'Crew en route.',
      },
    });
    setBanner(`Task #${taskId} updated to ${status}.`);
    await loadData();
  };

  const handleResolveReport = async (reportId: number) => {
    await apiRequest(`/api/authority/reports/${reportId}/resolve`, {
      method: 'POST',
      body: { resolution_notes: 'Street waste collected and disposed properly.' },
    });
    setBanner(`Report #${reportId} marked Resolved and citizen notified.`);
    await loadData();
  };

  const handleEmptyDustbin = async (bin: Dustbin) => {
    await apiRequest(`/api/admin/dustbins/${bin.id}`, {
      method: 'PATCH',
      body: { fill_level: 5, sensor_mode: bin.sensor_mode },
    });
    setBanner(`${bin.bin_code} marked emptied (5% fill level).`);
    await loadData();
  };

  const fullBins = dustbins.filter((b) => b.fill_level >= 76);
  const approvedQueue = reports.filter((r) => r.status === 'Approved');

  if (loading) {
    return <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Waste Management Authority Dispatch</h1>
        <p className="text-sm text-slate-600 mt-1">
          Monitor approved street cleanup reports, respond to full smart dustbins, and mark field collection tasks resolved.
        </p>
      </div>

      {banner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
          {banner}
        </div>
      )}

      {/* Authority Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 font-medium">Approved Reports Pending Pickup</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1">{approvedQueue.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 font-medium">Full Smart Dustbins (&ge;76%)</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-red-700 mt-1">{fullBins.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 font-medium">Open Collection Tasks</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {tasks.filter((t) => t.task_status !== 'Completed').length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 font-medium">Resolved Reports</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#14532D] mt-1">
            {reports.filter((r) => r.status === 'Resolved').length}
          </div>
        </div>
      </div>

      {/* Live Dispatch Map */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Collection Route &amp; GPS Locations (OpenStreetMap)</h2>
        <LeafletMap dustbins={dustbins} reports={reports} height="320px" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Assigned Collection Tasks */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#14532D]" />
            <h2 className="text-base font-semibold text-slate-900">Assigned Collection Tasks</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {tasks.map((t) => (
              <div key={t.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-900">Task #{t.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-700">{t.priority} Priority</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#14532D]">{t.task_status}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">
                    {t.report_id
                      ? `Report #${t.report_id} (${t.category_name}) — ${t.report_location}`
                      : `Smart Dustbin ${t.bin_code} — ${t.dustbin_name} (${t.dustbin_fill}%)`}
                  </div>
                  <div className="text-xs text-slate-500">{t.resolution_notes}</div>
                </div>
                {t.task_status !== 'Completed' && (
                  <div className="flex items-center gap-2 shrink-0">
                    {t.task_status === 'Assigned' && (
                      <button
                        type="button"
                        onClick={() => handleTaskStatus(t.id, 'In Progress')}
                        className="py-1.5 px-3 border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 rounded-lg whitespace-nowrap"
                      >
                        Start Dispatch
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTaskStatus(t.id, 'Completed')}
                      className="py-1.5 px-3 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg flex items-center gap-1 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Completed</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Full Dustbins Alert Queue */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            <h2 className="text-base font-semibold text-slate-900">Full Smart Dustbins (&ge;76%)</h2>
          </div>
          {fullBins.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">All smart dustbins are currently below 76% capacity.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {fullBins.map((b) => (
                <div key={b.id} className="p-5 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">{b.bin_code}</span>
                      <DustbinStatusLabel status={b.status} />
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1">{b.name}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3" />
                      <span>{b.zone}</span>
                      <span>·</span>
                      <span className="font-mono font-bold text-red-700">{b.fill_level}% full</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEmptyDustbin(b)}
                    className="py-1.5 px-3 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg whitespace-nowrap"
                  >
                    Mark Emptied
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Approved Garbage Reports Queue */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <Truck className="w-4 h-4 text-[#14532D]" />
          <h2 className="text-base font-semibold text-slate-900">Approved &amp; Resolved Cleanup Reports</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                <th className="py-2.5 px-4">Report</th>
                <th className="py-2.5 px-4">Material</th>
                <th className="py-2.5 px-4">GPS Location</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {reports.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">#{r.id}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{r.category_name}</td>
                  <td className="py-3 px-4">
                    <div className="text-slate-900">{r.location_description}</div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {r.latitude.toFixed(5)}, {r.longitude.toFixed(5)}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <ReportStatusLabel status={r.status} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    {r.status === 'Approved' ? (
                      <button
                        type="button"
                        onClick={() => handleResolveReport(r.id)}
                        className="py-1.5 px-3 bg-[#14532D] hover:bg-[#166534] text-white font-semibold rounded-md"
                      >
                        Mark Resolved
                      </button>
                    ) : (
                      <span className="text-slate-400">Completed</span>
                    )}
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
