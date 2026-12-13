import type { ChartConfiguration } from 'chart.js';
import { Activity, Battery, Crosshair, MapPin, Radio, RefreshCw, Send } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import { ChartCanvas } from '../components/ChartCanvas.tsx';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { DustbinStatusLabel } from '../components/StatusText.tsx';
import type { Dustbin, GarbageReport, IoTSensorReading, User } from '../types.ts';

interface DustbinsIoTPageProps {
  currentUser: User;
}

export const DustbinsIoTPage: React.FC<DustbinsIoTPageProps> = ({ currentUser }) => {
  const [dustbins, setDustbins] = useState<Dustbin[]>([]);
  const [reports, setReports] = useState<GarbageReport[]>([]);
  const [readings, setReadings] = useState<IoTSensorReading[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 9.9252, lng: 78.1198 });
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Empty' | 'Half Full' | 'Full'>('ALL');
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [bannerMsg, setBannerMsg] = useState('');

  // Webhook tester state
  const [webhookBin, setWebhookBin] = useState('BIN-102');
  const [webhookFill, setWebhookFill] = useState(84);
  const [webhookTemp, setWebhookTemp] = useState(23.2);
  const [webhookBattery, setWebhookBattery] = useState(91);
  const [webhookSending, setWebhookSending] = useState(false);

  const loadData = async (lat = coords.lat, lng = coords.lng) => {
    try {
      const [binRes, repRes] = await Promise.all([
        apiRequest<{ dustbins: Dustbin[]; recentReadings: IoTSensorReading[] }>(
          `/api/dustbins?lat=${lat}&lng=${lng}`
        ),
        apiRequest<{ reports: GarbageReport[] }>('/api/reports?scope=map'),
      ]);
      setDustbins(binRes.dustbins);
      setReadings(binRes.recentReadings);
      setReports(repRes.reports);
      if (binRes.dustbins.length > 0 && !binRes.dustbins.some((b) => b.bin_code === webhookBin)) {
        setWebhookBin(binRes.dustbins[0].bin_code);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleFindNearby = () => {
    if (!navigator.geolocation) {
      loadData(coords.lat, coords.lng);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) };
        setCoords(next);
        loadData(next.lat, next.lng);
      },
      () => loadData(coords.lat, coords.lng)
    );
  };

  const handleSimulateCycle = async () => {
    setSimulating(true);
    setBannerMsg('');
    try {
      const res = await apiRequest<{ note: string; updatedCount: number; newlyFullBins: string[] }>(
        '/api/iot/simulate',
        { method: 'POST' }
      );
      setBannerMsg(
        `${res.note} Updated ${res.updatedCount} bins.${
          res.newlyFullBins.length > 0 ? ` Full alert triggered for: ${res.newlyFullBins.join(', ')}.` : ''
        }`
      );
      await loadData();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  const handleWebhookTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setWebhookSending(true);
    setBannerMsg('');
    try {
      const res = await apiRequest<{ bin_code: string; fill_level: number; status: string }>('/api/iot/readings', {
        method: 'POST',
        body: {
          bin_code: webhookBin,
          fill_level: Number(webhookFill),
          temperature_c: Number(webhookTemp),
          battery_pct: Number(webhookBattery),
        },
      });
      setBannerMsg(
        `IoT Webhook accepted: ${res.bin_code} updated to ${res.fill_level}% (${res.status}) via /api/iot/readings.`
      );
      await loadData();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Webhook test failed.');
    } finally {
      setWebhookSending(false);
    }
  };

  const filteredBins = dustbins.filter((b) => (statusFilter === 'ALL' ? true : b.status === statusFilter));

  const fillBarConfig = useMemo<ChartConfiguration>(() => {
    const ordered = [...dustbins].sort((a, b) => a.bin_code.localeCompare(b.bin_code));
    return {
      type: 'bar',
      data: {
        labels: ordered.map((b) => b.bin_code),
        datasets: [
          {
            label: 'Fill Level (%)',
            data: ordered.map((b) => b.fill_level),
            backgroundColor: ordered.map((b) =>
              b.status === 'Full' ? '#DC2626' : b.status === 'Half Full' ? '#D97706' : '#16A34A'
            ),
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, max: 100 } },
      },
    };
  }, [dustbins]);

  const trendLineConfig = useMemo<ChartConfiguration>(() => {
    const topBins = dustbins.slice(0, 3);
    const datasets = topBins.map((bin, idx) => {
      const binReadings = readings
        .filter((r) => r.dustbin_id === bin.id)
        .slice(0, 8)
        .reverse();
      const colors = ['#14532D', '#0D9488', '#D97706'];
      return {
        label: bin.bin_code,
        data: binReadings.map((r) => r.fill_level),
        borderColor: colors[idx % colors.length],
        backgroundColor: colors[idx % colors.length],
        tension: 0.3,
      };
    });
    const maxLen = Math.max(1, ...datasets.map((d) => d.data.length));
    const labels = Array.from({ length: maxLen }, (_, i) => `T-${maxLen - 1 - i}`);
    return {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, max: 100 } },
      },
    };
  }, [dustbins, readings]);

  const canControlIoT = currentUser.role === 'admin' || currentUser.role === 'authority';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Smart Dustbins, IoT Telemetry &amp; Live Map</h1>
          <p className="text-sm text-slate-600 mt-1">
            OpenStreetMap bin &amp; report tracking, nearby unit distance sorting, and simulated / webhook IoT sensor ingestion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleFindNearby}
            className="py-2 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <Crosshair className="w-3.5 h-3.5 text-[#14532D]" />
            <span>Sort Nearby Bins (GPS)</span>
          </button>
          {canControlIoT && (
            <button
              type="button"
              disabled={simulating}
              onClick={handleSimulateCycle}
              className="py-2 px-3.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${simulating ? 'animate-spin' : ''}`} />
              <span>Run Simulated Sensor Mode</span>
            </button>
          )}
        </div>
      </div>

      {bannerMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
          {bannerMsg}
        </div>
      )}

      {/* OpenStreetMap Interactive View */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Live District Map (OpenStreetMap)</h2>
            <p className="text-xs text-slate-500">
              Showing {dustbins.length} smart dustbins and {reports.length} geo-tagged garbage reports · Click map to recalculate nearby distances
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span>Empty (0–30%)</span>
            <span aria-hidden="true">·</span>
            <span>Half Full (31–75%)</span>
            <span aria-hidden="true">·</span>
            <span>Full (76–100%)</span>
          </div>
        </div>
        <LeafletMap
          dustbins={filteredBins}
          reports={reports}
          selectedCoords={coords}
          onSelectCoords={(lat, lng) => {
            setCoords({ lat, lng });
            loadData(lat, lng);
          }}
          height="360px"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Current Fill Levels by Dustbin</h2>
          <p className="text-xs text-slate-500 mb-4">Color-coded against Empty (0–30%), Half Full (31–75%), Full (76–100%)</p>
          <ChartCanvas config={fillBarConfig} height={230} ariaLabel="Dustbin fill levels bar chart" />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">IoT Sensor Reading Trend</h2>
          <p className="text-xs text-slate-500 mb-4">Recent fill-level readings recorded from simulated &amp; webhook telemetry</p>
          <ChartCanvas config={trendLineConfig} height={230} ariaLabel="IoT sensor telemetry history line chart" />
        </div>
      </div>

      {/* Filter & Dustbin Cards Grid */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Smart Dustbin Fleet ({filteredBins.length})</h2>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
            {(['ALL', 'Empty', 'Half Full', 'Full'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab === 'ALL' ? 'All Bins' : tab}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="h-40 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredBins.map((bin) => (
              <div key={bin.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">{bin.bin_code}</span>
                    <DustbinStatusLabel status={bin.status} />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-2">{bin.name}</h3>
                  <div className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{bin.zone}</span>
                    {bin.distance_km !== null && bin.distance_km !== undefined && (
                      <span>· {bin.distance_km} km</span>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Fill Capacity</span>
                    <span className="font-mono tabular-nums font-bold text-slate-900">{bin.fill_level}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        bin.status === 'Full'
                          ? 'bg-red-600'
                          : bin.status === 'Half Full'
                            ? 'bg-amber-500'
                            : 'bg-[#16A34A]'
                      }`}
                      style={{ width: `${bin.fill_level}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                    <span className="flex items-center gap-1">
                      <Battery className="w-3 h-3" />
                      {bin.battery_pct}%
                    </span>
                    <span className="flex items-center gap-1">
                      <Radio className="w-3 h-3" />
                      {bin.sensor_mode === 'iot_webhook' ? 'Hardware IoT' : 'Simulated'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    Updated: {new Date(bin.last_updated + 'Z').toLocaleTimeString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Hardware IoT Webhook API Endpoint Tester */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#14532D]" />
              <span>IoT Hardware Ingestion Endpoint (<span className="font-mono">POST /api/iot/readings</span>)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect real ESP32 / LoRaWAN ultrasonic sensors directly to this endpoint, or test a live JSON sensor payload below.
            </p>
          </div>
        </div>

        <form onSubmit={handleWebhookTest} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Dustbin ID</label>
            <select
              value={webhookBin}
              onChange={(e) => setWebhookBin(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            >
              {dustbins.map((b) => (
                <option key={b.id} value={b.bin_code}>
                  {b.bin_code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Fill Level (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={webhookFill}
              onChange={(e) => setWebhookFill(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Temp (°C)</label>
            <input
              type="number"
              step="0.1"
              value={webhookTemp}
              onChange={(e) => setWebhookTemp(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Battery (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={webhookBattery}
              onChange={(e) => setWebhookBattery(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={webhookSending}
            className="py-2 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{webhookSending ? 'Sending...' : 'Send IoT Payload'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
