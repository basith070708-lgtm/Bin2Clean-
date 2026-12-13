import L from 'leaflet';
import React, { useEffect, useRef } from 'react';
import type { Dustbin, GarbageReport } from '../types.ts';

export const MADURAI_CENTER: [number, number] = [9.9252, 78.1198];

interface MaduraiLandmark {
  name: string;
  area: string;
  road: string;
  lat: number;
  lng: number;
}

const MADURAI_LANDMARKS: MaduraiLandmark[] = [
  {
    name: 'Meenakshi Amman Temple',
    area: 'Madurai Main · Heritage Core',
    road: 'West Chitrai St / East Avani Moola St',
    lat: 9.9195,
    lng: 78.1193,
  },
  {
    name: 'Madurai Junction Railway Station',
    area: 'West Veli Street',
    road: 'West Veli St · NH 85 Access',
    lat: 9.9197,
    lng: 78.1103,
  },
  {
    name: 'Periyar Bus Stand',
    area: 'Ellis Nagar / Town Hall',
    road: 'T.P.K. Road · Kamarajar Salai Link',
    lat: 9.9154,
    lng: 78.1135,
  },
  {
    name: 'Goripalayam Junction',
    area: 'Vaigai North Bank',
    road: 'Alagar Kovil Main Rd · Panagal Rd',
    lat: 9.9320,
    lng: 78.1286,
  },
  {
    name: 'Anna Nagar',
    area: 'East Madurai',
    road: '80 Feet Rd · Anna Nagar Main Rd',
    lat: 9.9225,
    lng: 78.1489,
  },
  {
    name: 'KK Nagar',
    area: 'North-East Madurai',
    road: 'Alagar Kovil Rd · Lake View Rd',
    lat: 9.9365,
    lng: 78.1422,
  },
  {
    name: 'Mattuthavani Bus Terminus (MGR)',
    area: 'Mattuthavani',
    road: 'Melur Main Rd (NH 38) · Ring Road',
    lat: 9.9465,
    lng: 78.1516,
  },
  {
    name: 'Thiruparankundram',
    area: 'South-West Madurai',
    road: 'GST Road (NH 44) · Thiruparankundram Rd',
    lat: 9.8780,
    lng: 78.0719,
  },
];

interface LeafletMapProps {
  dustbins?: Dustbin[];
  reports?: GarbageReport[];
  selectedCoords?: { lat: number; lng: number } | null;
  onSelectCoords?: (lat: number, lng: number) => void;
  center?: [number, number];
  zoom?: number;
  height?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Projects legacy seeded demo coordinates onto the Madurai city grid around (9.9252, 78.1198)
 * while preserving real Madurai/India coordinates verbatim.
 */
function resolveMaduraiCoords(lat: number, lng: number): [number, number] {
  const isLegacyDemoGrid = lat >= 37.70 && lat <= 37.85 && lng >= -122.48 && lng <= -122.35;
  if (!isLegacyDemoGrid) {
    return [lat, lng];
  }
  const projectedLat = MADURAI_CENTER[0] + (lat - 37.777) * 2.2;
  const projectedLng = MADURAI_CENTER[1] + (lng + 122.416) * 2.2;
  return [Number(projectedLat.toFixed(6)), Number(projectedLng.toFixed(6))];
}

function buildDustbinIcon(bin: Dustbin): L.DivIcon {
  const color = bin.status === 'Full' ? '#DC2626' : bin.status === 'Half Full' ? '#D97706' : '#16A34A';
  const html = `
    <div style="display:flex;align-items:center;gap:4px;background:#FFFFFF;border:2px solid ${color};border-radius:8px;padding:3px 7px;box-shadow:0 2px 6px rgba(15,23,42,0.18);font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;color:#0F172A;white-space:nowrap;">
      <span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${color};"></span>
      <span>${escapeHtml(bin.bin_code)} · ${bin.fill_level}%</span>
    </div>
  `;
  return L.divIcon({
    className: 'bin2clean-marker',
    html,
    iconSize: [112, 26],
    iconAnchor: [56, 13],
  });
}

function buildReportIcon(report: GarbageReport): L.DivIcon {
  const color =
    report.status === 'Resolved'
      ? '#0D9488'
      : report.status === 'Approved'
        ? '#16A34A'
        : report.status === 'Rejected'
          ? '#DC2626'
          : '#D97706';
  const html = `
    <div style="width:26px;height:26px;border-radius:9999px;background:${color};border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;">
      R
    </div>
  `;
  return L.divIcon({
    className: 'bin2clean-marker',
    html,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function buildLandmarkIcon(landmark: MaduraiLandmark): L.DivIcon {
  const html = `
    <div style="display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,0.92);border:1px solid #94A3B8;border-radius:6px;padding:2px 6px;box-shadow:0 1px 4px rgba(15,23,42,0.12);font-family:'DM Sans',sans-serif;font-size:10px;font-weight:600;color:#334155;white-space:nowrap;">
      <span style="display:inline-block;width:6px;height:6px;border-radius:9999px;background:#14532D;"></span>
      <span>${escapeHtml(landmark.name)}</span>
    </div>
  `;
  return L.divIcon({
    className: 'bin2clean-marker',
    html,
    iconSize: [140, 20],
    iconAnchor: [70, 10],
  });
}

function buildSelectedPinIcon(): L.DivIcon {
  const html = `
    <div style="width:28px;height:28px;border-radius:9999px;background:#14532D;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(20,83,45,0.45);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:12px;font-weight:700;">
      +
    </div>
  `;
  return L.divIcon({
    className: 'bin2clean-marker',
    html,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  dustbins = [],
  reports = [],
  selectedCoords = null,
  onSelectCoords,
  center = MADURAI_CENTER,
  zoom = 13,
  height = '380px',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const clickHandlerRef = useRef(onSelectCoords);

  clickHandlerRef.current = onSelectCoords;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const initialCenter = resolveMaduraiCoords(center[0], center[1]);

    const map = L.map(el, {
      center: initialCenter,
      zoom,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors · Madurai, Tamil Nadu',
      maxZoom: 19,
    }).addTo(map);

    L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(map);

    const RecenterControl = L.Control.extend({
      options: { position: 'topright' as L.ControlPosition },
      onAdd: () => {
        const btn = L.DomUtil.create('button', 'leaflet-bar');
        btn.type = 'button';
        btn.title = 'Center map on Madurai (9.9252, 78.1198)';
        btn.innerHTML = 'Madurai';
        btn.style.background = '#FFFFFF';
        btn.style.color = '#14532D';
        btn.style.fontFamily = "'DM Sans', sans-serif";
        btn.style.fontSize = '11px';
        btn.style.fontWeight = '700';
        btn.style.padding = '5px 10px';
        btn.style.border = '1px solid #CBD5E1';
        btn.style.borderRadius = '6px';
        btn.style.cursor = 'pointer';
        btn.style.boxShadow = '0 1px 4px rgba(15,23,42,0.14)';
        L.DomEvent.disableClickPropagation(btn);
        L.DomEvent.on(btn, 'click', () => {
          map.setView(MADURAI_CENTER, 13, { animate: true });
        });
        return btn;
      },
    });
    new RecenterControl().addTo(map);

    const group = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (clickHandlerRef.current) {
        clickHandlerRef.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(el);

    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Important Madurai city landmarks & key road junctions
    for (const lm of MADURAI_LANDMARKS) {
      const marker = L.marker([lm.lat, lm.lng], { icon: buildLandmarkIcon(lm) });
      marker.bindPopup(
        `<div style="font-family:'DM Sans',sans-serif;min-width:190px;max-width:250px;">
          <div style="font-weight:700;color:#14532D;margin-bottom:2px;">${escapeHtml(lm.name)}</div>
          <div style="font-size:12px;color:#334155;">${escapeHtml(lm.area)}</div>
          <div style="font-size:11px;color:#475569;margin-top:4px;">Road: ${escapeHtml(lm.road)}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#64748B;margin-top:4px;">${lm.lat.toFixed(4)}, ${lm.lng.toFixed(4)}</div>
        </div>`,
        { maxWidth: 260 }
      );
      marker.addTo(group);
    }

    // Smart Garbage Bin markers (distinct rectangular telemetry badges)
    for (const bin of dustbins) {
      const [mLat, mLng] = resolveMaduraiCoords(bin.latitude, bin.longitude);
      const marker = L.marker([mLat, mLng], { icon: buildDustbinIcon(bin) });
      marker.bindPopup(
        `<div style="font-family:'DM Sans',sans-serif;min-width:190px;max-width:250px;">
          <div style="font-size:10px;font-weight:700;color:#14532D;letter-spacing:0.03em;">SMART GARBAGE BIN</div>
          <div style="font-weight:700;color:#0F172A;margin-top:2px;">${escapeHtml(bin.bin_code)} · ${escapeHtml(bin.name)}</div>
          <div style="font-size:12px;color:#475569;margin-top:2px;">Zone: ${escapeHtml(bin.zone)} · Madurai</div>
          <div style="font-size:12px;color:#0F172A;margin-top:4px;">Fill Level: <strong>${bin.fill_level}%</strong> (${escapeHtml(bin.status)})</div>
          <div style="font-size:11px;color:#64748B;margin-top:2px;">Battery: ${bin.battery_pct}% · ${escapeHtml(bin.sensor_mode)}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#64748B;margin-top:3px;">${mLat.toFixed(5)}, ${mLng.toFixed(5)}</div>
        </div>`,
        { maxWidth: 260 }
      );
      marker.addTo(group);
    }

    // Garbage Reporting location markers (distinct circular pins)
    for (const rep of reports) {
      const [mLat, mLng] = resolveMaduraiCoords(rep.latitude, rep.longitude);
      const marker = L.marker([mLat, mLng], { icon: buildReportIcon(rep) });
      marker.bindPopup(
        `<div style="font-family:'DM Sans',sans-serif;min-width:190px;max-width:250px;">
          <div style="font-size:10px;font-weight:700;color:#B45309;letter-spacing:0.03em;">GARBAGE REPORT LOCATION</div>
          <div style="font-weight:700;color:#0F172A;margin-top:2px;">Report #${rep.id} · ${escapeHtml(rep.category_name)}</div>
          <div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(rep.location_description)}</div>
          <div style="font-size:12px;color:#0F172A;margin-top:4px;">Status: <strong>${escapeHtml(rep.status)}</strong></div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#64748B;margin-top:3px;">${mLat.toFixed(5)}, ${mLng.toFixed(5)}</div>
        </div>`,
        { maxWidth: 260 }
      );
      marker.addTo(group);
    }

    if (selectedCoords) {
      const [sLat, sLng] = resolveMaduraiCoords(selectedCoords.lat, selectedCoords.lng);
      L.marker([sLat, sLng], { icon: buildSelectedPinIcon() })
        .bindPopup(
          `<div style="font-family:'DM Sans',sans-serif;font-size:12px;">
            <div style="font-weight:700;color:#14532D;">Selected Madurai Location</div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#475569;margin-top:2px;">${sLat.toFixed(5)}, ${sLng.toFixed(5)}</div>
          </div>`,
          { maxWidth: 240 }
        )
        .addTo(group);
      map.panTo([sLat, sLng], { animate: true });
    }
  }, [dustbins, reports, selectedCoords]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="w-full min-h-[260px] rounded-xl border border-slate-200 overflow-hidden bg-slate-100"
    />
  );
};
