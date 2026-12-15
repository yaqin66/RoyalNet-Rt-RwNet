import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  customersApi,
  gisApi,
  oltApi,
  type CustomerSummary,
  type OltDeviceItem,
} from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { CustomSelect, type SelectOption } from '../../components/CustomSelect';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormModal } from '../../components/FormModal';

interface TopologyServer {
  readonly id: string;
  readonly kode: string;
  readonly nama: string;
  readonly alamat: string | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly isOnline: boolean;
}

interface TopologyNode {
  readonly id: string;
  readonly kode: string;
  readonly nama: string;
  readonly nodeType: 'ODC' | 'ODP';
  readonly parentKode: string | null;
  readonly oltKode: string;
  readonly ponPort: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly totalPorts: number;
  readonly usedPorts: number;
  readonly address: string;
  readonly status: string;
  readonly isOnline: boolean;
  readonly routePath: [number, number][] | null;
}

interface TopologyCustomer {
  readonly id: string;
  readonly customerCode: string;
  readonly fullName: string;
  readonly pppoeUsername: string | null;
  readonly customerStatus: string;
  readonly isolateStatus: string;
  readonly opticalStatus: string;
  readonly rxPowerDbm: string | null;
  readonly odpId: string | null;
  readonly odpKode: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly address: string | null;
  readonly isOnline: boolean;
  readonly routePath: [number, number][] | null;
}

type PickTarget = 'node' | 'customer' | 'server' | null;
type DeleteTarget =
  | { readonly kind: 'node'; readonly id: string; readonly label: string }
  | { readonly kind: 'server'; readonly id: string; readonly label: string }
  | { readonly kind: 'unmap'; readonly customerId: string; readonly label: string }
  | null;

// const NODE_TYPE_OPTIONS: readonly SelectOption[] = [
//   { value: 'ODC', label: 'ODC (Optical Distribution Cabinet)' },
//   { value: 'ODP', label: 'ODP (Optical Distribution Point)' },
// ];

// const NODE_STATUS_OPTIONS: readonly SelectOption[] = [
//   { value: 'active', label: 'Active' },
//   { value: 'maintenance', label: 'Maintenance' },
//   { value: 'full', label: 'Full / Penuh' },
// ];

// const PON_PORT_OPTIONS: readonly SelectOption[] = Array.from({ length: 16 }, (_, idx) => ({
//   value: `PON ${idx + 1}`,
//   label: `PON ${idx + 1}`,
// }));

const DEFAULT_CENTER: [number, number] = [-6.3025, 106.6695];

export function TopologyMapPage() {
  const { can } = useAuth();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [servers, setServers] = useState<TopologyServer[]>([]);
  const [nodes, setNodes] = useState<TopologyNode[]>([]);
  const [customers, setCustomers] = useState<TopologyCustomer[]>([]);
  const [allCustomers, setAllCustomers] = useState<CustomerSummary[]>([]);
  const [olts, setOlts] = useState<OltDeviceItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [pickMode, setPickMode] = useState<PickTarget>(null);
  const [drawingRoute, setDrawingRoute] = useState(false);
  const [routePoints, setRoutePoints] = useState<[number, number][]>([]);

  // Modal Node ODC / ODP
  const [showNodeModal, setShowNodeModal] = useState(false);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [nodeKode, setNodeKode] = useState('');
  const [nodeNama, setNodeNama] = useState('');
  const [nodeType, setNodeType] = useState<'ODC' | 'ODP'>('ODP');
  const [parentKode, setParentKode] = useState('');
  const [oltKode, setOltKode] = useState('');
  const [ponPort, setPonPort] = useState('PON 1');
  const [totalPorts, setTotalPorts] = useState(16);
  const [nodeStatus, setNodeStatus] = useState('active');
  const [nodeLat, setNodeLat] = useState('-6.3025');
  const [nodeLng, setNodeLng] = useState('106.6695');
  const [nodeAddress, setNodeAddress] = useState('');
  const [savingNode, setSavingNode] = useState(false);

  // Modal Map Pelanggan ke ODP
  const [showMapModal, setShowMapModal] = useState(false);
  const [mapCustomerId, setMapCustomerId] = useState('');
  const [mapOdpId, setMapOdpId] = useState('');
  const [mapLat, setMapLat] = useState('-6.3025');
  const [mapLng, setMapLng] = useState('106.6695');
  const [savingMap, setSavingMap] = useState(false);

  // Modal Server / POP
  const [showServerModal, setShowServerModal] = useState(false);
  const [serverKode, setServerKode] = useState('POP-BSD');
  const [serverNama, setServerNama] = useState('POP RoyalNet');
  const [serverAlamat, setServerAlamat] = useState('');
  const [serverLat, setServerLat] = useState('-6.3025');
  const [serverLng, setServerLng] = useState('106.6695');
  const [savingServer, setSavingServer] = useState(false);

  // Konfirmasi Hapus / Unmap
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);

  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTopology = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const [topoRes, custRes, oltRes] = await Promise.all([
        gisApi.getTopology(),
        customersApi.list({ limit: 300 }),
        oltApi.listOlts().catch(() => ({ data: [] as OltDeviceItem[] })),
      ]);
      setServers(topoRes.servers);
      setNodes(topoRes.nodes);
      setCustomers(topoRes.customers);
      setAllCustomers(custRes.data);
      setOlts(oltRes.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat topologi GIS');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTopology();
  }, [loadTopology]);

  // Inisialisasi Peta Leaflet
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 15,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Handler klik peta untuk pick koordinat atau gambar jalur kabel
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));

      if (drawingRoute) {
        setRoutePoints((prev) => [...prev, [lat, lng]]);
        return;
      }

      if (pickMode === 'node') {
        setNodeLat(String(lat));
        setNodeLng(String(lng));
        setPickMode(null);
        setShowNodeModal(true);
      } else if (pickMode === 'customer') {
        setMapLat(String(lat));
        setMapLng(String(lng));
        setPickMode(null);
        setShowMapModal(true);
      } else if (pickMode === 'server') {
        setServerLat(String(lat));
        setServerLng(String(lng));
        setPickMode(null);
        setShowServerModal(true);
      }
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
    };
  }, [pickMode, drawingRoute]);

  // Render marker & jalur kabel pada Leaflet
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    for (const srv of servers) {
      L.circleMarker([srv.latitude, srv.longitude], {
        radius: 9,
        color: '#3f57d6',
        weight: 2.5,
        fillColor: srv.isOnline ? '#10b981' : '#ef4444',
        fillOpacity: 0.9,
      })
        .bindPopup(`<strong>${srv.kode}</strong> — ${srv.nama}<br/>${srv.alamat ?? ''}`)
        .addTo(group);
    }

    const nodeMap = new Map<string, TopologyNode>();
    for (const n of nodes) {
      nodeMap.set(n.kode, n);
    }

    for (const n of nodes) {
      const isOdc = n.nodeType === 'ODC';
      L.circleMarker([n.latitude, n.longitude], {
        radius: isOdc ? 8 : 6.5,
        color: isOdc ? '#d97706' : '#4f6ef7',
        weight: 2,
        fillColor: n.isOnline ? (isOdc ? '#f59e0b' : '#6366f1') : '#ef4444',
        fillOpacity: 0.85,
      })
        .bindPopup(
          `<strong>${n.kode}</strong> (${n.nodeType})<br/>${n.nama}<br/>Port: ${n.usedPorts}/${n.totalPorts} • ${n.ponPort}`,
        )
        .addTo(group);

      if (n.routePath && n.routePath.length > 1) {
        L.polyline(n.routePath, {
          color: isOdc ? '#d97706' : '#4f6ef7',
          weight: isOdc ? 3 : 2,
          dashArray: isOdc ? undefined : '5,5',
          opacity: 0.8,
        }).addTo(group);
      } else if (n.parentKode && nodeMap.has(n.parentKode)) {
        const parent = nodeMap.get(n.parentKode)!;
        L.polyline(
          [
            [parent.latitude, parent.longitude],
            [n.latitude, n.longitude],
          ],
          {
            color: isOdc ? '#d97706' : '#6366f1',
            weight: 2,
            opacity: 0.65,
          },
        ).addTo(group);
      }
    }

    for (const cust of customers) {
      if (cust.latitude == null || cust.longitude == null) continue;
      L.circleMarker([cust.latitude, cust.longitude], {
        radius: 5,
        color: cust.isOnline ? '#059669' : '#dc2626',
        weight: 1.5,
        fillColor: cust.isOnline ? '#10b981' : '#f87171',
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<strong>${cust.fullName}</strong> (${cust.customerCode})<br/>ODP: ${cust.odpKode ?? '-'} • RX: ${cust.rxPowerDbm ?? '-'} dBm`,
        )
        .addTo(group);

      if (cust.routePath && cust.routePath.length > 1) {
        L.polyline(cust.routePath, {
          color: '#10b981',
          weight: 1.75,
          opacity: 0.75,
        }).addTo(group);
      } else if (cust.odpKode && nodeMap.has(cust.odpKode)) {
        const odp = nodeMap.get(cust.odpKode)!;
        L.polyline(
          [
            [odp.latitude, odp.longitude],
            [cust.latitude, cust.longitude],
          ],
          {
            color: '#10b981',
            weight: 1.5,
            dashArray: '3,4',
            opacity: 0.65,
          },
        ).addTo(group);
      }
    }

    if (routePoints.length > 0) {
      L.polyline(routePoints, {
        color: '#e11d48',
        weight: 3,
        dashArray: '6,4',
      }).addTo(group);
    }
  }, [servers, nodes, customers, routePoints]);

  const odcOptions = useMemo<SelectOption[]>(
    () => [
      { value: '', label: '-- Tanpa Parent ODC (Langsung OLT) --' },
      ...nodes
        .filter((n) => n.nodeType === 'ODC')
        .map((odc) => ({
          value: odc.kode,
          label: `${odc.kode} — ${odc.nama}`,
          subLabel: `${odc.oltKode} • ${odc.ponPort}`,
        })),
    ],
    [nodes],
  );

  const odpOptions = useMemo<SelectOption[]>(
    () =>
      nodes
        .filter((n) => n.nodeType === 'ODP')
        .map((odp) => ({
          value: odp.kode,
          label: `${odp.kode} — ${odp.nama}`,
          subLabel: `Port terpakai: ${odp.usedPorts}/${odp.totalPorts}`,
        })),
    [nodes],
  );

  const oltOptions = useMemo<SelectOption[]>(
    () => [
      { value: '', label: '-- Pilih OLT --' },
      ...olts.map((o) => ({
        value: o.kode,
        label: `${o.kode} — ${o.nama}`,
        subLabel: o.mgmt_host,
      })),
    ],
    [olts],
  );

  const unmappedCustomerOptions = useMemo<SelectOption[]>(() => {
    const mappedIds = new Set(customers.filter((c) => c.odpId).map((c) => c.id));
    return allCustomers
      .filter((c) => !mappedIds.has(c.id))
      .map((c) => ({
        value: c.id,
        label: `${c.fullName} (${c.customerCode})`,
        subLabel: c.planNama || c.phone,
      }));
  }, [allCustomers, customers]);

  const openCreateNodeModal = () => {
    setEditingNodeId(null);
    setNodeKode('');
    setNodeNama('');
    setNodeType('ODP');
    setParentKode(odcOptions[1]?.value ?? '');
    setOltKode(oltOptions[1]?.value ?? '');
    setPonPort('PON 1');
    setTotalPorts(16);
    setNodeStatus('active');
    setNodeAddress('');
    setRoutePoints([]);
    setShowNodeModal(true);
  };

  const openEditNodeModal = (node: TopologyNode) => {
    setEditingNodeId(node.id);
    setNodeKode(node.kode);
    setNodeNama(node.nama);
    setNodeType(node.nodeType);
    setParentKode(node.parentKode ?? '');
    setOltKode(node.oltKode || '');
    setPonPort(node.ponPort || 'PON 1');
    setTotalPorts(node.totalPorts);
    setNodeStatus(node.status || 'active');
    setNodeLat(String(node.latitude));
    setNodeLng(String(node.longitude));
    setNodeAddress(node.address || '');
    setRoutePoints(node.routePath ?? []);
    setShowNodeModal(true);
  };

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingNode(true);
      setErrorMsg(null);
      const payload = {
        kode: nodeKode.trim().toUpperCase(),
        nama: nodeNama.trim(),
        nodeType,
        parentKode: parentKode || undefined,
        oltKode: oltKode || undefined,
        ponPort: ponPort || undefined,
        totalPorts: Number(totalPorts),
        latitude: Number(nodeLat),
        longitude: Number(nodeLng),
        address: nodeAddress.trim() || undefined,
        status: nodeStatus,
        routePath: routePoints.length > 1 ? routePoints : undefined,
      };

      if (editingNodeId) {
        await gisApi.updateNode(editingNodeId, payload);
        setInfoMsg(`Node ${payload.kode} berhasil diperbarui.`);
      } else {
        await gisApi.createNode(payload);
        setInfoMsg(`Node ${payload.kode} berhasil ditambahkan ke peta GIS.`);
      }

      setShowNodeModal(false);
      setEditingNodeId(null);
      setRoutePoints([]);
      await loadTopology();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan node GIS');
    } finally {
      setSavingNode(false);
    }
  };

  const handleSaveCustomerMap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mapCustomerId || !mapOdpId) return;
    try {
      setSavingMap(true);
      setErrorMsg(null);
      await gisApi.mapCustomer({
        customerId: mapCustomerId,
        opticalPointId: mapOdpId,
        latitude: Number(mapLat),
        longitude: Number(mapLng),
        routePath: routePoints.length > 1 ? routePoints : undefined,
      });
      setInfoMsg('Lokasi pelanggan & jalur dropcore berhasil dipetakan ke ODP.');
      setShowMapModal(false);
      setMapCustomerId('');
      setRoutePoints([]);
      await loadTopology();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memetakan pelanggan');
    } finally {
      setSavingMap(false);
    }
  };

  const handleSaveServer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingServer(true);
      setErrorMsg(null);
      await gisApi.saveServer({
        kode: serverKode.trim().toUpperCase(),
        nama: serverNama.trim(),
        alamat: serverAlamat.trim() || undefined,
        latitude: Number(serverLat),
        longitude: Number(serverLng),
      });
      setInfoMsg(`Titik POP / Server ${serverKode.trim().toUpperCase()} berhasil disimpan.`);
      setShowServerModal(false);
      await loadTopology();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan titik server/POP');
    } finally {
      setSavingServer(false);
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      setErrorMsg(null);
      if (deleteTarget.kind === 'node') {
        await gisApi.deleteNode(deleteTarget.id);
        setInfoMsg(`Node ${deleteTarget.label} berhasil dihapus.`);
      } else if (deleteTarget.kind === 'server') {
        await gisApi.deleteServer(deleteTarget.id);
        setInfoMsg(`Titik server ${deleteTarget.label} berhasil dihapus.`);
      } else if (deleteTarget.kind === 'unmap') {
        await gisApi.unmapCustomer(deleteTarget.customerId);
        setInfoMsg(`Pemetaan ODP untuk ${deleteTarget.label} berhasil dilepas.`);
      }
      setDeleteTarget(null);
      await loadTopology();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses penghapusan');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Aksi Utama */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Peta Topologi FTTH & Manajemen ODC / ODP (GIS)</h2>
          <p className="page-subtitle">
            {servers.length} POP/Server • {nodes.length} Node ODC/ODP • {customers.length} Pelanggan Terpetakan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void loadTopology()} className="btn-ghost text-xs">
            Refresh Peta
          </button>
          {can('olt:write') && (
            <>
              <button
                type="button"
                onClick={() => {
                  setServerLat('-6.3025');
                  setServerLng('106.6695');
                  setShowServerModal(true);
                }}
                className="btn-ghost text-xs"
              >
                + Titik POP/Server
              </button>
              <button
                type="button"
                onClick={openCreateNodeModal}
                className="btn-primary text-xs"
              >
                + Tambah ODC / ODP
              </button>
              <button
                type="button"
                onClick={() => {
                  setMapOdpId(odpOptions[0]?.value ?? '');
                  setRoutePoints([]);
                  setShowMapModal(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white shadow-sm transition"
              >
                + Petakan Pelanggan
              </button>
            </>
          )}
        </div>
      </div>

      {/* Toolbar Mode Pilih Koordinat & Gambar Jalur Kabel */}
      <div className="surface p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-ink-500 dark:text-ink-400 font-medium">Mode Peta:</span>
          <button
            type="button"
            onClick={() => {
              setDrawingRoute(false);
              setPickMode((prev) => (prev === 'node' ? null : 'node'));
            }}
            className={`px-3 py-1.5 rounded-xl font-medium border transition ${pickMode === 'node'
                ? 'bg-brand-600 text-white border-brand-600'
                : 'btn-ghost'
              }`}
          >
            {pickMode === 'node' ? 'Klik Peta untuk Koordinat Node...' : 'Ambil Koordinat Node'}
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawingRoute(false);
              setPickMode((prev) => (prev === 'customer' ? null : 'customer'));
            }}
            className={`px-3 py-1.5 rounded-xl font-medium border transition ${pickMode === 'customer'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'btn-ghost'
              }`}
          >
            {pickMode === 'customer'
              ? 'Klik Peta untuk Lokasi Pelanggan...'
              : 'Ambil Koordinat Pelanggan'}
          </button>

          <button
            type="button"
            onClick={() => {
              setPickMode(null);
              setDrawingRoute((prev) => !prev);
            }}
            className={`px-3 py-1.5 rounded-xl font-medium border transition ${drawingRoute
                ? 'bg-amber-600 text-white border-amber-600'
                : 'btn-ghost'
              }`}
          >
            {drawingRoute
              ? `Menggambar Jalur (${routePoints.length} titik) — Klik Lagi untuk Selesai`
              : 'Gambar Jalur Kabel'}
          </button>

          {routePoints.length > 0 && (
            <button
              type="button"
              onClick={() => setRoutePoints([])}
              className="btn-danger px-2.5 py-1.5 text-[11px]"
            >
              Reset Jalur ({routePoints.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-500 dark:text-ink-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> POP / Pelanggan Online
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> ODC
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> ODP
          </span>
        </div>
      </div>

      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-xs flex justify-between">
          <span>{infoMsg}</span>
          <button type="button" onClick={() => setInfoMsg(null)}>✕</button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200 text-accent-700 dark:text-accent-300 text-xs flex justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>✕</button>
        </div>
      )}

      {/* Kanvas Peta Leaflet */}
      <div className="surface overflow-hidden">
        <div
          ref={mapContainerRef}
          className="w-full h-[440px] z-0"
          aria-label="Peta Topologi Jaringan FTTH"
        />
      </div>

      {/* Daftar Node ODC / ODP & Pelanggan Terpetakan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface overflow-hidden">
          <div className="px-4 py-3.5 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Daftar Node ODC & ODP
            </h3>
            <span className="counter-pill">{nodes.length} node</span>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="py-3 px-4 font-medium">Kode & Nama</th>
                  <th className="py-3 px-4 font-medium">Tipe & Port</th>
                  <th className="py-3 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-ink-400">
                      Memuat node GIS...
                    </td>
                  </tr>
                ) : nodes.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-ink-400">
                      Belum ada node ODC/ODP terdaftar.
                    </td>
                  </tr>
                ) : (
                  nodes.map((n) => (
                    <tr key={n.id}>
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs font-semibold text-brand-600 dark:text-brand-400">
                          {n.kode}
                        </div>
                        <div className="text-xs text-ink-800 dark:text-ink-100">{n.nama}</div>
                        <div className="text-[11px] text-ink-400">
                          {n.parentKode ? `Parent: ${n.parentKode} • ` : ''}
                          {n.ponPort}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className={n.nodeType === 'ODC' ? 'badge-warning' : 'badge-brand'}>
                          {n.nodeType}
                        </span>
                        <div className="text-[11px] font-mono tabular-nums text-ink-500 mt-1">
                          {n.usedPorts}/{n.totalPorts} port
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {can('olt:write') && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditNodeModal(n)}
                              className="btn-ghost px-2.5 py-1 text-[11px]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({ kind: 'node', id: n.id, label: n.kode })
                              }
                              className="btn-danger px-2.5 py-1 text-[11px]"
                            >
                              Hapus
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="surface overflow-hidden">
          <div className="px-4 py-3.5 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Pelanggan Terpetakan di ODP
            </h3>
            <span className="counter-pill">{customers.length} titik</span>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="py-3 px-4 font-medium">Pelanggan</th>
                  <th className="py-3 px-4 font-medium">ODP & Redaman</th>
                  <th className="py-3 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-ink-400">
                      Belum ada pelanggan yang dipetakan ke ODP.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-4">
                        <div className="font-medium text-xs text-ink-800 dark:text-ink-100">
                          {c.fullName}
                        </div>
                        <div className="text-[11px] font-mono text-ink-400">{c.customerCode}</div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="badge-neutral font-mono">{c.odpKode || '-'}</span>
                        <div className="text-[11px] font-mono text-ink-500 mt-1 tabular-nums">
                          RX: {c.rxPowerDbm ? `${c.rxPowerDbm} dBm` : '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {can('olt:write') && c.odpId && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'unmap',
                                customerId: c.id,
                                label: c.fullName,
                              })
                            }
                            className="btn-danger px-2.5 py-1 text-[11px]"
                          >
                            Lepas
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Tambah / Edit Node ODC / ODP */}
      <FormModal
        open={showNodeModal}
        title={editingNodeId ? `Edit Node ${nodeKode}` : 'Tambah Node ODC / ODP'}
        maxWidthClass="max-w-lg"
        onClose={() => setShowNodeModal(false)}
      >
        <form onSubmit={(e) => void handleSaveNode(e)} className="space-y-3.5">
          {/* Isi form node ODC / ODP */}
          <div className="flex justify-end gap-2 pt-3 border-t border-ink-100 dark:border-ink-700">
            <button type="button" onClick={() => setShowNodeModal(false)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" disabled={savingNode} className="btn-primary">
              {savingNode ? 'Menyimpan...' : 'Simpan Node'}
            </button>
          </div>
        </form>
      </FormModal>

      <FormModal
        open={showMapModal}
        title="Petakan Pelanggan ke ODP"
        maxWidthClass="max-w-md"
        onClose={() => setShowMapModal(false)}
      >
        <form onSubmit={(e) => void handleSaveCustomerMap(e)} className="space-y-3.5">
          {/* Isi form pemetaan pelanggan */}
          <div className="flex justify-end gap-2 pt-3 border-t border-ink-100 dark:border-ink-700">
            <button type="button" onClick={() => setShowMapModal(false)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" disabled={savingMap} className="btn-primary">
              {savingMap ? 'Menyimpan...' : 'Simpan Pemetaan'}
            </button>
          </div>
        </form>
      </FormModal>

      <FormModal
        open={showServerModal}
        title="Titik POP / Server Core"
        maxWidthClass="max-w-md"
        onClose={() => setShowServerModal(false)}
      >
        <form onSubmit={(e) => void handleSaveServer(e)} className="space-y-3.5">
          {/* Isi form POP / Server */}
          <div className="flex justify-end gap-2 pt-3 border-t border-ink-100 dark:border-ink-700">
            <button type="button" onClick={() => setShowServerModal(false)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" disabled={savingServer} className="btn-primary">
              {savingServer ? 'Menyimpan...' : 'Simpan POP'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Modal Pemetaan Pelanggan ke ODP */}
      {showMapModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/45 backdrop-blur-xs">
          <div className="w-full max-w-md surface p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700 pb-3">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                Petakan Pelanggan ke ODP
              </h3>
              <button
                type="button"
                onClick={() => setShowMapModal(false)}
                className="text-ink-400 hover:text-ink-700 text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveCustomerMap(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Pilih Pelanggan *</label>
                <CustomSelect
                  required
                  value={mapCustomerId}
                  onChange={setMapCustomerId}
                  options={unmappedCustomerOptions}
                  placeholder="-- Pilih Pelanggan --"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Pilih ODP Tujuan *</label>
                <CustomSelect
                  required
                  value={mapOdpId}
                  onChange={setMapOdpId}
                  options={odpOptions}
                  placeholder="-- Pilih ODP --"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Latitude *</label>
                  <input
                    type="text"
                    required
                    value={mapLat}
                    onChange={(e) => setMapLat(e.target.value)}
                    className="field font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Longitude *</label>
                  <input
                    type="text"
                    required
                    value={mapLng}
                    onChange={(e) => setMapLng(e.target.value)}
                    className="field font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-ink-100 dark:border-ink-700">
                <button
                  type="button"
                  onClick={() => setShowMapModal(false)}
                  className="btn-ghost"
                >
                  Batal
                </button>
                <button type="submit" disabled={savingMap} className="btn-primary">
                  {savingMap ? 'Menyimpan...' : 'Simpan Pemetaan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Titik POP / Server */}
      {showServerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/45 backdrop-blur-xs">
          <div className="w-full max-w-md surface p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700 pb-3">
              <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
                Titik POP / Server Core
              </h3>
              <button
                type="button"
                onClick={() => setShowServerModal(false)}
                className="text-ink-400 hover:text-ink-700 text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveServer(e)} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Kode POP *</label>
                  <input
                    type="text"
                    required
                    value={serverKode}
                    onChange={(e) => setServerKode(e.target.value.toUpperCase())}
                    className="field font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Nama POP / Server *</label>
                  <input
                    type="text"
                    required
                    value={serverNama}
                    onChange={(e) => setServerNama(e.target.value)}
                    className="field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Latitude *</label>
                  <input
                    type="text"
                    required
                    value={serverLat}
                    onChange={(e) => setServerLat(e.target.value)}
                    className="field font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Longitude *</label>
                  <input
                    type="text"
                    required
                    value={serverLng}
                    onChange={(e) => setServerLng(e.target.value)}
                    className="field font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Alamat</label>
                <input
                  type="text"
                  value={serverAlamat}
                  onChange={(e) => setServerAlamat(e.target.value)}
                  className="field"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-ink-100 dark:border-ink-700">
                <button
                  type="button"
                  onClick={() => setShowServerModal(false)}
                  className="btn-ghost"
                >
                  Batal
                </button>
                <button type="submit" disabled={savingServer} className="btn-primary">
                  {savingServer ? 'Menyimpan...' : 'Simpan POP'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title={
          deleteTarget?.kind === 'unmap'
            ? 'Lepas Pemetaan ODP Pelanggan?'
            : 'Hapus Titik dari Topologi GIS?'
        }
        description={
          deleteTarget
            ? `Konfirmasi tindakan untuk '${deleteTarget.label}'. Data topologi terkait akan diperbarui di server.`
            : ''
        }
        confirmLabel="Ya, Konfirmasi"
        busy={deleting}
        onConfirm={() => void executeDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}