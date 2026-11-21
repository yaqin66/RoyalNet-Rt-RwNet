import { useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { gisApi, oltApi, type OltDeviceItem } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export interface ServerNodeItem {
  id: string;
  kode: string;
  nama: string;
  alamat: string | null;
  latitude: number;
  longitude: number;
  isOnline: boolean;
}

export interface DistributionNodeItem {
  id: string;
  kode: string;
  nama: string;
  nodeType: 'ODC' | 'ODP';
  parentKode?: string | null;
  oltKode: string;
  ponPort: string;
  latitude: number;
  longitude: number;
  totalPorts: number;
  usedPorts: number;
  address: string;
  status: string;
  isOnline: boolean;
  routePath?: [number, number][] | null;
}

export interface CustomerNodeItem {
  id: string;
  customerCode: string;
  fullName: string;
  pppoeUsername: string | null;
  customerStatus: string;
  isolateStatus: string;
  opticalStatus: string;
  rxPowerDbm: string | null;
  odpId: string | null;
  odpKode: string | null;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  isOnline: boolean;
  routePath?: [number, number][] | null;
}

interface DeleteConfirmTarget {
  kind: 'SERVER' | 'NODE' | 'CUSTOMER';
  id: string;
  code: string;
  name: string;
  subtitle: string;
  warningText: string;
}

async function fetchRoadRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
): Promise<[number, number][]> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) return [[fromLat, fromLng], [toLat, toLng]];
    const data = (await res.json()) as {
      routes?: Array<{ geometry?: { coordinates?: [number, number][] } }>;
    };
    const coords = data.routes?.[0]?.geometry?.coordinates;
    if (!coords || coords.length === 0) return [[fromLat, fromLng], [toLat, toLng]];
    return coords.map(([lng, lat]) => [lat, lng] as [number, number]);
  } catch {
    return [[fromLat, fromLng], [toLat, toLng]];
  }
}

function createNodeIcon(color: string, label: string, pulse = false) {
  return L.divIcon({
    className: 'custom-ftth-marker',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <div style="
          background:${color};
          color:#fff;
          font-size:10px;
          font-weight:700;
          padding:3px 7px;
          border-radius:999px;
          border:2px solid #fff;
          box-shadow:0 2px 8px rgba(0,0,0,0.28);
          white-space:nowrap;
          ${pulse ? 'animation:ftth-node-pulse 2s infinite;' : ''}
        ">${label}</div>
        <div style="width:2px;height:6px;background:${color};"></div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function MapClickPicker({
  active,
  onPick,
}: {
  active: boolean;
  onPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (active) {
        onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    },
  });
  return null;
}

function FlyToPoint({ center }: { center: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.flyTo(center, 17, { duration: 0.7 });
    }
  }, [center, map]);
  return null;
}

export function TopologyMapPage() {
  const { can } = useAuth();
  const [olts, setOlts] = useState<OltDeviceItem[]>([]);
  const [servers, setServers] = useState<ServerNodeItem[]>([]);
  const [nodes, setNodes] = useState<DistributionNodeItem[]>([]);
  const [customers, setCustomers] = useState<CustomerNodeItem[]>([]);
  const [roadRoutes, setRoadRoutes] = useState<Record<string, [number, number][]>>({});

  const [flyCenter, setFlyCenter] = useState<[number, number] | null>(null);
  const [pickMode, setPickMode] = useState<'NONE' | 'NODE' | 'CUSTOMER'>('NONE');

  // Filter daftar node
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'SERVER' | 'ODC' | 'ODP'>('ALL');
  const [search, setSearch] = useState('');

  // Modal Tambah / Edit Node (Server / ODC / ODP)
  const [showNodeForm, setShowNodeForm] = useState(false);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [newKode, setNewKode] = useState('');
  const [newNama, setNewNama] = useState('');
  const [newType, setNewType] = useState<'SERVER' | 'ODC' | 'ODP'>('ODP');
  const [newParentKode, setNewParentKode] = useState('ODC-MJL-01');
  const [newOltKode, setNewOltKode] = useState('olt-01');
  const [newPonPort, setNewPonPort] = useState('0/1');
  const [newLat, setNewLat] = useState('');
  const [newLng, setNewLng] = useState('');
  const [newPorts, setNewPorts] = useState(8);
  const [newStatus, setNewStatus] = useState('active');
  const [newAddress, setNewAddress] = useState('');

  // Modal Pemetaan / Edit Rumah Pelanggan ke ODP
  const [showMapCustModal, setShowMapCustModal] = useState(false);
  const [mapCustomerId, setMapCustomerId] = useState('');
  const [mapOdpId, setMapOdpId] = useState('');
  const [custLat, setCustLat] = useState('');
  const [custLng, setCustLng] = useState('');

  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // State Modal Konfirmasi Hapus Modern
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && deleteTarget && !deleting) {
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget, deleting]);

  const requestDeleteServer = (srv: ServerNodeItem) => {
    setDeleteTarget({
      kind: 'SERVER',
      id: srv.id,
      code: srv.kode,
      name: srv.nama,
      subtitle: srv.alamat ?? 'Server Core MikroTik & OLT',
      warningText:
        'Titik Server/POP ini akan dinonaktifkan dari peta topologi dan jalur feeder ke ODC tidak akan tampil.',
    });
  };

  const requestDeleteNode = (node: DistributionNodeItem) => {
    setDeleteTarget({
      kind: 'NODE',
      id: node.id,
      code: node.kode,
      name: node.nama,
      subtitle: `${node.nodeType} • ${node.oltKode} (PON ${node.ponPort})`,
      warningText:
        node.nodeType === 'ODC'
          ? 'Relasi induk ODC pada ODP di bawahnya akan dilepas secara otomatis.'
          : 'Pin dan jalur kabel dropcore pelanggan yang terhubung ke ODP ini akan dilepas dari peta.',
    });
  };

  const requestUnmapCustomer = (cust: CustomerNodeItem) => {
    setDeleteTarget({
      kind: 'CUSTOMER',
      id: cust.id,
      code: cust.customerCode,
      name: cust.fullName,
      subtitle: `ODP Sumber: ${cust.odpKode ?? '-'}`,
      warningText:
        'Hanya pin lokasi GPS dan jalur kabel dropcore di peta yang dihapus; data akun & tagihan pelanggan tetap aman.',
    });
  };

  const executeConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      setErrorMsg(null);

      if (deleteTarget.kind === 'SERVER') {
        await gisApi.deleteServer(deleteTarget.id);
        setInfoMsg(`Lokasi Server '${deleteTarget.code}' berhasil dihapus dari peta.`);
      } else if (deleteTarget.kind === 'NODE') {
        await gisApi.deleteNode(deleteTarget.id);
        setInfoMsg(`Titik distribusi '${deleteTarget.code}' berhasil dihapus.`);
      } else {
        await gisApi.unmapCustomer(deleteTarget.id);
        setInfoMsg(`Pemetaan lokasi pelanggan '${deleteTarget.name}' berhasil dihapus.`);
      }

      setDeleteTarget(null);
      await loadTopology();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data dari peta');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const loadTopology = async () => {
    try {
      const data = await gisApi.getTopology();
      setServers(data.servers);
      setNodes(data.nodes);
      setCustomers(data.customers);

      const nextRoutes: Record<string, [number, number][]> = {};
      const primaryServer = data.servers[0];

      for (const node of data.nodes) {
        if (node.routePath && node.routePath.length > 1) {
          nextRoutes[`node:${node.id}`] = node.routePath;
          continue;
        }
        if (node.nodeType === 'ODC' && primaryServer) {
          nextRoutes[`node:${node.id}`] = await fetchRoadRoute(
            primaryServer.latitude,
            primaryServer.longitude,
            node.latitude,
            node.longitude,
          );
        } else if (node.nodeType === 'ODP') {
          const parentOdc =
            data.nodes.find((p) => p.kode === node.parentKode) ??
            data.nodes.find((p) => p.nodeType === 'ODC');
          if (parentOdc) {
            nextRoutes[`node:${node.id}`] = await fetchRoadRoute(
              parentOdc.latitude,
              parentOdc.longitude,
              node.latitude,
              node.longitude,
            );
          }
        }
      }

      for (const cust of data.customers) {
        if (cust.latitude === null || cust.longitude === null) continue;
        if (cust.routePath && cust.routePath.length > 1) {
          nextRoutes[`cust:${cust.id}`] = cust.routePath;
          continue;
        }
        const parentOdp =
          data.nodes.find((n) => n.id === cust.odpId || n.kode === cust.odpKode) ??
          data.nodes.find((n) => n.nodeType === 'ODP');
        if (parentOdp) {
          nextRoutes[`cust:${cust.id}`] = await fetchRoadRoute(
            parentOdp.latitude,
            parentOdp.longitude,
            cust.latitude,
            cust.longitude,
          );
        }
      }

      setRoadRoutes(nextRoutes);
    } catch {
      // ignore error
    }
  };

  useEffect(() => {
    void loadTopology();
    void oltApi
      .listOlts()
      .then((res) => {
        setOlts(res.data);
        if (res.data.length > 0) setNewOltKode(res.data[0]!.kode);
      })
      .catch(() => undefined);

    const timer = setInterval(() => void loadTopology(), 30_000);
    return () => clearInterval(timer);
  }, []);

  const stats = useMemo(() => {
    const odcList = nodes.filter((n) => n.nodeType === 'ODC');
    const odpList = nodes.filter((n) => n.nodeType === 'ODP');
    const totalOdpPorts = odpList.reduce((acc, n) => acc + n.totalPorts, 0);
    const usedOdpPorts = odpList.reduce((acc, n) => acc + n.usedPorts, 0);
    const mappedCustomers = customers.filter((c) => c.latitude !== null);
    const onlineCustomers = mappedCustomers.filter((c) => c.isOnline).length;
    return {
      odcCount: odcList.length,
      odpCount: odpList.length,
      usedOdpPorts,
      totalOdpPorts,
      freeOdpPorts: Math.max(0, totalOdpPorts - usedOdpPorts),
      onlineCustomers,
      mappedCustomersCount: mappedCustomers.length,
      mappedCustomers,
    };
  }, [nodes, customers]);

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nodes.filter((n) => {
      if (typeFilter === 'SERVER') return false;
      if (typeFilter !== 'ALL' && n.nodeType !== typeFilter) return false;
      if (!q) return true;
      return (
        n.kode.toLowerCase().includes(q) ||
        n.nama.toLowerCase().includes(q) ||
        n.address.toLowerCase().includes(q)
      );
    });
  }, [nodes, typeFilter, search]);

  const openCreateNodeForm = (defaultType: 'SERVER' | 'ODC' | 'ODP' = 'ODP') => {
    setEditingNodeId(null);
    setNewType(defaultType);
    setNewKode('');
    setNewNama('');
    setNewParentKode(nodes.find((n) => n.nodeType === 'ODC')?.kode ?? 'ODC-MJL-01');
    setNewPonPort('0/1');
    setNewPorts(defaultType === 'ODC' ? 32 : 8);
    setNewStatus('active');
    setNewLat('');
    setNewLng('');
    setNewAddress('');
    setShowMapCustModal(false);
    setShowNodeForm(true);
  };

  const openEditServerForm = (srv: ServerNodeItem) => {
    setEditingNodeId(srv.id);
    setNewType('SERVER');
    setNewKode(srv.kode);
    setNewNama(srv.nama);
    setNewLat(String(srv.latitude));
    setNewLng(String(srv.longitude));
    setNewAddress(srv.alamat ?? '');
    setShowMapCustModal(false);
    setShowNodeForm(true);
  };

  const openEditNodeForm = (node: DistributionNodeItem) => {
    setEditingNodeId(node.id);
    setNewType(node.nodeType);
    setNewKode(node.kode);
    setNewNama(node.nama);
    setNewParentKode(node.parentKode ?? 'ODC-MJL-01');
    setNewOltKode(node.oltKode);
    setNewPonPort(node.ponPort);
    setNewPorts(node.totalPorts);
    setNewStatus(node.status);
    setNewLat(String(node.latitude));
    setNewLng(String(node.longitude));
    setNewAddress(node.address === '-' ? '' : node.address);
    setShowMapCustModal(false);
    setShowNodeForm(true);
  };

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setErrorMsg(null);
      const lat = Number(newLat);
      const lng = Number(newLng);
      const upperKode = newKode.trim().toUpperCase();

      if (newType === 'SERVER') {
        await gisApi.saveServer({
          kode: upperKode,
          nama: newNama.trim(),
          alamat: newAddress.trim() || undefined,
          latitude: lat,
          longitude: lng,
        });
        setInfoMsg(`Lokasi Server / POP '${upperKode}' berhasil disimpan.`);
      } else {
        const origin =
          newType === 'ODC'
            ? servers[0]
            : nodes.find((n) => n.kode === newParentKode.trim().toUpperCase()) ?? servers[0];
        const routePath = origin
          ? await fetchRoadRoute(origin.latitude, origin.longitude, lat, lng)
          : undefined;

        if (editingNodeId) {
          await gisApi.updateNode(editingNodeId, {
            kode: upperKode,
            nama: newNama.trim(),
            nodeType: newType,
            parentKode: newType === 'ODP' ? newParentKode.trim().toUpperCase() : undefined,
            oltKode: newOltKode.trim(),
            ponPort: newPonPort.trim(),
            totalPorts: Number(newPorts),
            latitude: lat,
            longitude: lng,
            address: newAddress.trim() || undefined,
            status: newStatus,
            routePath,
          });
          setInfoMsg(`Titik ${newType} '${upperKode}' & jalur kabel jalan raya berhasil diperbarui.`);
        } else {
          await gisApi.createNode({
            kode: upperKode,
            nama: newNama.trim(),
            nodeType: newType,
            parentKode: newType === 'ODP' ? newParentKode.trim().toUpperCase() : undefined,
            oltKode: newOltKode.trim(),
            ponPort: newPonPort.trim(),
            totalPorts: Number(newPorts),
            latitude: lat,
            longitude: lng,
            address: newAddress.trim() || undefined,
            routePath,
          });
          setInfoMsg(`Titik ${newType} '${upperKode}' & jalur kabel jalan raya berhasil ditambahkan.`);
        }
      }

      setShowNodeForm(false);
      setEditingNodeId(null);
      setPickMode('NONE');
      await loadTopology();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan titik node');
    } finally {
      setSaving(false);
    }
  };

  const openEditCustomerMap = (cust: CustomerNodeItem) => {
    setMapCustomerId(cust.id);
    setMapOdpId(cust.odpId ?? nodes.find((n) => n.nodeType === 'ODP')?.id ?? '');
    setCustLat(cust.latitude !== null ? String(cust.latitude) : '');
    setCustLng(cust.longitude !== null ? String(cust.longitude) : '');
    setShowNodeForm(false);
    setShowMapCustModal(true);
  };

  const handleMapCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mapCustomerId || !mapOdpId) return;
    try {
      setSaving(true);
      setErrorMsg(null);
      const lat = Number(custLat);
      const lng = Number(custLng);
      const odp = nodes.find((n) => n.id === mapOdpId);
      const routePath = odp
        ? await fetchRoadRoute(odp.latitude, odp.longitude, lat, lng)
        : undefined;

      await gisApi.mapCustomer({
        customerId: mapCustomerId,
        opticalPointId: mapOdpId,
        latitude: lat,
        longitude: lng,
        routePath,
      });

      setInfoMsg('Jalur dropcore pelanggan mengikuti jalan raya berhasil disimpan.');
      setShowMapCustModal(false);
      setPickMode('NONE');
      await loadTopology();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memetakan rumah pelanggan');
    } finally {
      setSaving(false);
    }
  };

  const initialCenter: [number, number] = useMemo(() => {
    if (servers[0]) return [servers[0].latitude, servers[0].longitude];
    if (nodes[0]) return [nodes[0].latitude, nodes[0].longitude];
    return [-6.31842, 106.41215];
  }, [servers, nodes]);

  return (
    <div className="space-y-6">
      <style>{`
        @keyframes fiber-cable-flow {
          to {
            stroke-dashoffset: -28;
          }
        }
        @keyframes ftth-node-pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.06); }
        }
        .fiber-line-online {
          stroke-dasharray: 9, 5;
          animation: fiber-cable-flow 0.85s linear infinite;
        }
        .fiber-line-offline {
          stroke-dasharray: 6, 6;
          animation: none;
        }
      `}</style>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Peta Topologi Jalur Kabel FTTH (Server → ODC → ODP → Pelanggan)</h2>
          <p className="page-subtitle">
            Kelola koordinat Server, ODC, ODP, dan rumah pelanggan dengan jalur mengikuti jalan raya
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {can('customer:write') && (
            <button
              type="button"
              onClick={() => {
                setMapCustomerId('');
                setMapOdpId('');
                setCustLat('');
                setCustLng('');
                setShowNodeForm(false);
                setShowMapCustModal((v) => !v);
              }}
              className="btn-ghost inline-flex items-center gap-1.5 text-xs"
            >
              <span>+ Petakan Rumah Pelanggan</span>
            </button>
          )}
          {can('olt:write') && (
            <button
              type="button"
              onClick={() => openCreateNodeForm('ODP')}
              className="btn-primary inline-flex items-center gap-1.5 text-xs"
            >
              <span>+ Tambah Server / ODC / ODP</span>
            </button>
          )}
        </div>
      </div>

      {infoMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between gap-2.5">
          <span>{infoMsg}</span>
          <button type="button" onClick={() => setInfoMsg(null)} className="text-xs">✕</button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-accent-50 dark:bg-accent-500/10 border border-accent-200/80 dark:border-accent-500/30 text-accent-700 dark:text-accent-300 text-xs flex items-center justify-between gap-2.5">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-xs">✕</button>
        </div>
      )}

      {/* KPI Ringkas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">Server / POP & ODC</div>
          <div className="text-2xl font-semibold text-ink-800 dark:text-ink-100 tabular-nums mt-1.5">
            {servers.length} <span className="text-xs font-normal text-ink-400">POP</span> •{' '}
            {stats.odcCount} <span className="text-xs font-normal text-ink-400">ODC</span>
          </div>
        </div>
        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">Titik ODP Aktif</div>
          <div className="text-2xl font-semibold text-brand-600 dark:text-brand-400 tabular-nums mt-1.5">
            {stats.odpCount} <span className="text-xs font-normal text-ink-400">Titik ODP</span>
          </div>
        </div>
        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">Port ODP Tersedia</div>
          <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1.5">
            {stats.freeOdpPorts}{' '}
            <span className="text-xs font-normal text-ink-400">/ {stats.totalOdpPorts} Port</span>
          </div>
        </div>
        <div className="surface p-4">
          <div className="text-xs font-medium text-ink-500 dark:text-ink-400">Pelanggan Terpetakan</div>
          <div className="text-2xl font-semibold text-ink-800 dark:text-ink-100 tabular-nums mt-1.5">
            {stats.onlineCustomers}{' '}
            <span className="text-xs font-normal text-emerald-500">Online</span>{' '}
            <span className="text-xs font-normal text-ink-400">/ {stats.mappedCustomersCount} titik</span>
          </div>
        </div>
      </div>

      {/* Form Tambah / Update Server, ODC, atau ODP */}
      {showNodeForm && (
        <form onSubmit={(e) => void handleSaveNode(e)} className="surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700/80 pb-3">
            <span className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              {editingNodeId ? `Edit Titik ${newType}` : `Tambah Titik Baru (Server / ODC / ODP)`}
            </span>
            <button
              type="button"
              onClick={() => setPickMode((m) => (m === 'NODE' ? 'NONE' : 'NODE'))}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                pickMode === 'NODE'
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-brand-50 text-brand-700 border-brand-200'
              }`}
            >
              {pickMode === 'NODE' ? 'Klik titik di peta sekarang...' : '📍 Ambil Koordinat dari Peta'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Tipe Node</label>
              <select
                value={newType}
                disabled={editingNodeId !== null && newType === 'SERVER'}
                onChange={(e) => setNewType(e.target.value as 'SERVER' | 'ODC' | 'ODP')}
                className="field"
              >
                <option value="SERVER">SERVER / POP (Pusat Core)</option>
                <option value="ODC">ODC (Kabinet Distribusi)</option>
                <option value="ODP">ODP (Splitter Pelanggan)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Kode Node *</label>
              <input
                type="text"
                required
                placeholder={newType === 'SERVER' ? 'POP-01' : 'ODP-MJL-03A'}
                value={newKode}
                onChange={(e) => setNewKode(e.target.value)}
                className="field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Nama Lokasi / Tiang *</label>
              <input
                type="text"
                required
                placeholder="Nama lokasi perangkat"
                value={newNama}
                onChange={(e) => setNewNama(e.target.value)}
                className="field"
              />
            </div>

            {newType !== 'SERVER' && (
              <>
                <div>
                  <label className="block text-xs font-medium mb-1">Kapasitas Port</label>
                  <select
                    value={newPorts}
                    onChange={(e) => setNewPorts(Number(e.target.value))}
                    className="field"
                  >
                    <option value={8}>1:8 (8 Port)</option>
                    <option value={16}>1:16 (16 Port)</option>
                    <option value={32}>1:32 (32 Port ODC)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Uplink OLT</label>
                  <select
                    value={newOltKode}
                    onChange={(e) => setNewOltKode(e.target.value)}
                    className="field"
                  >
                    {olts.length > 0 ? (
                      olts.map((o) => (
                        <option key={o.id} value={o.kode}>
                          {o.nama} ({o.kode})
                        </option>
                      ))
                    ) : (
                      <option value="olt-01">olt-01</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">PON & Induk ODC</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newPonPort}
                      onChange={(e) => setNewPonPort(e.target.value)}
                      className="field w-20"
                    />
                    {newType === 'ODP' && (
                      <input
                        type="text"
                        value={newParentKode}
                        onChange={(e) => setNewParentKode(e.target.value)}
                        placeholder="ODC-MJL-01"
                        className="field flex-1"
                      />
                    )}
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Latitude *</label>
              <input
                type="number"
                step="any"
                required
                placeholder="-6.31842"
                value={newLat}
                onChange={(e) => setNewLat(e.target.value)}
                className="field tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Longitude *</label>
              <input
                type="number"
                step="any"
                required
                placeholder="106.41215"
                value={newLng}
                onChange={(e) => setNewLng(e.target.value)}
                className="field tabular-nums"
              />
            </div>

            {editingNodeId && newType !== 'SERVER' && (
              <div>
                <label className="block text-xs font-medium mb-1">Status Operasional</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="field"
                >
                  <option value="active">Aktif (Online)</option>
                  <option value="maintenance">Maintenance / Gangguan (Offline)</option>
                  <option value="full">Penuh (Full)</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Alamat / Patokan Lokasi</label>
            <input
              type="text"
              placeholder="Contoh: Jl. Raya Munjul No. 12"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              className="field"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowNodeForm(false);
                setEditingNodeId(null);
              }}
              className="btn-ghost"
            >
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Menyimpan...' : editingNodeId ? 'Simpan Perubahan' : 'Simpan Titik & Jalur'}
            </button>
          </div>
        </form>
      )}

      {/* Form Pemetaan / Update Rumah Pelanggan ke ODP */}
      {showMapCustModal && (
        <form onSubmit={(e) => void handleMapCustomer(e)} className="surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-ink-100 dark:border-ink-700/80 pb-3">
            <span className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Pemetaan Koordinat Rumah Pelanggan & Jalur Dropcore dari ODP
            </span>
            <button
              type="button"
              onClick={() => setPickMode((m) => (m === 'CUSTOMER' ? 'NONE' : 'CUSTOMER'))}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                pickMode === 'CUSTOMER'
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-brand-50 text-brand-700 border-brand-200'
              }`}
            >
              {pickMode === 'CUSTOMER' ? 'Klik lokasi rumah di peta...' : '📍 Pilih Lokasi Rumah di Peta'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium mb-1">Pilih Pelanggan *</label>
              <select
                required
                value={mapCustomerId}
                onChange={(e) => setMapCustomerId(e.target.value)}
                className="field"
              >
                <option value="">-- Pilih Pelanggan --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.customerCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">ODP Sumber *</label>
              <select
                required
                value={mapOdpId}
                onChange={(e) => setMapOdpId(e.target.value)}
                className="field"
              >
                <option value="">-- Pilih ODP --</option>
                {nodes
                  .filter((n) => n.nodeType === 'ODP')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.kode} ({o.nama})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Latitude Rumah *</label>
              <input
                type="number"
                step="any"
                required
                value={custLat}
                onChange={(e) => setCustLat(e.target.value)}
                className="field tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Longitude Rumah *</label>
              <input
                type="number"
                step="any"
                required
                value={custLng}
                onChange={(e) => setCustLng(e.target.value)}
                className="field tabular-nums"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowMapCustModal(false)} className="btn-ghost">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Menyimpan...' : 'Simpan Jalur Dropcore'}
            </button>
          </div>
        </form>
      )}

      {/* Peta Interaktif Leaflet */}
      <div className="surface overflow-hidden">
        <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Visualisasi Jalur Kabel Optik Live (Mengikuti Jalan Raya)
            </h3>
            <p className="text-[11px] text-ink-400 mt-0.5">
              Klik marker node di peta untuk membuka aksi cepat Update / Hapus
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-ink-600 dark:text-ink-300">
              <span className="w-5 h-0.5 border-t-2 border-dashed border-indigo-600"></span>
              Feeder (Server → ODC)
            </span>
            <span className="inline-flex items-center gap-1.5 text-ink-600 dark:text-ink-300">
              <span className="w-5 h-0.5 border-t-2 border-dashed border-sky-500"></span>
              Distribusi (ODC → ODP)
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-600 font-medium">
              <span className="w-5 h-0.5 border-t-2 border-dashed border-emerald-500"></span>
              Online (Bergerak)
            </span>
            <span className="inline-flex items-center gap-1.5 text-rose-600 font-medium">
              <span className="w-5 h-0.5 border-t-2 border-dashed border-rose-500"></span>
              Offline / LOS (Diam)
            </span>
          </div>
        </div>

        <div className="h-[460px] w-full relative z-0">
          <MapContainer center={initialCenter} zoom={16} className="h-full w-full">
            <TileLayer
              attribution='© OpenStreetMap contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FlyToPoint center={flyCenter} />
            <MapClickPicker
              active={pickMode !== 'NONE'}
              onPick={(lat, lng) => {
                if (pickMode === 'NODE') {
                  setNewLat(String(lat));
                  setNewLng(String(lng));
                } else if (pickMode === 'CUSTOMER') {
                  setCustLat(String(lat));
                  setCustLng(String(lng));
                }
                setPickMode('NONE');
              }}
            />

            {nodes.map((node) => {
              const positions = roadRoutes[`node:${node.id}`];
              if (!positions || positions.length < 2) return null;
              const isOdc = node.nodeType === 'ODC';
              const color = !node.isOnline ? '#ef4444' : isOdc ? '#4f46e5' : '#0284c7';
              return (
                <Polyline
                  key={`line-node-${node.id}`}
                  positions={positions}
                  pathOptions={{
                    color,
                    weight: isOdc ? 4.5 : 3.5,
                    opacity: 0.9,
                    className: node.isOnline ? 'fiber-line-online' : 'fiber-line-offline',
                  }}
                />
              );
            })}

            {customers.map((cust) => {
              if (cust.latitude === null || cust.longitude === null) return null;
              const positions = roadRoutes[`cust:${cust.id}`];
              if (!positions || positions.length < 2) return null;
              return (
                <Polyline
                  key={`line-cust-${cust.id}`}
                  positions={positions}
                  pathOptions={{
                    color: cust.isOnline ? '#10b981' : '#ef4444',
                    weight: 3,
                    opacity: 0.95,
                    className: cust.isOnline ? 'fiber-line-online' : 'fiber-line-offline',
                  }}
                />
              );
            })}

            {servers.map((srv) => (
              <Marker
                key={`srv-${srv.id}`}
                position={[srv.latitude, srv.longitude]}
                icon={createNodeIcon('#1e1b4b', `🖥️ ${srv.kode}`, srv.isOnline)}
              >
                <Popup>
                  <div className="text-xs space-y-1.5">
                    <div className="font-bold">{srv.nama} ({srv.kode})</div>
                    <div>{srv.alamat ?? 'Server Core MikroTik & OLT'}</div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openEditServerForm(srv)}
                        className="px-2 py-1 rounded bg-indigo-600 text-white text-[11px]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteServer(srv)}
                        className="px-2 py-1 rounded bg-rose-600 text-white text-[11px]"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

            {nodes.map((node) => (
              <Marker
                key={`marker-node-${node.id}`}
                position={[node.latitude, node.longitude]}
                icon={createNodeIcon(
                  node.nodeType === 'ODC' ? '#4f46e5' : '#0284c7',
                  `${node.kode} (${node.usedPorts}/${node.totalPorts})`,
                  node.isOnline,
                )}
              >
                <Popup>
                  <div className="text-xs space-y-1.5">
                    <div className="font-bold">{node.kode} — {node.nama}</div>
                    <div>Tipe: {node.nodeType} • Uplink: {node.oltKode} (PON {node.ponPort})</div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openEditNodeForm(node)}
                        className="px-2 py-1 rounded bg-indigo-600 text-white text-[11px]"
                      >
                        Update
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteNode(node)}
                        className="px-2 py-1 rounded bg-rose-600 text-white text-[11px]"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

            {customers.map((cust) => {
              if (cust.latitude === null || cust.longitude === null) return null;
              return (
                <Marker
                  key={`marker-cust-${cust.id}`}
                  position={[cust.latitude, cust.longitude]}
                  icon={createNodeIcon(
                    cust.isOnline ? '#059669' : '#dc2626',
                    `${cust.isOnline ? '🟢' : '🔴'} ${cust.fullName}`,
                    cust.isOnline,
                  )}
                >
                  <Popup>
                    <div className="text-xs space-y-1.5">
                      <div className="font-bold">{cust.fullName} ({cust.customerCode})</div>
                      <div>ODP: {cust.odpKode ?? '-'} • Status: {cust.isOnline ? 'ONLINE' : 'OFFLINE'}</div>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openEditCustomerMap(cust)}
                          className="px-2 py-1 rounded bg-indigo-600 text-white text-[11px]"
                        >
                          Edit Lokasi
                        </button>
                        <button
                          type="button"
                          onClick={() => requestUnmapCustomer(cust)}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-[11px]"
                        >
                          Hapus Pin
                        </button>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      </div>

      {/* Tabel Daftar Server, ODC & ODP dengan Kolom Action */}
      <div className="surface overflow-hidden">
        <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Daftar Titik Infrastruktur (Server / POP, ODC & ODP)
            </h3>
            <span className="counter-pill">
              {(typeFilter === 'ALL' || typeFilter === 'SERVER' ? servers.length : 0) + filteredNodes.length} titik
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              placeholder="Cari kode Server/ODP/ODC atau alamat..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="field sm:w-64"
            />
            <div className="inline-flex items-center p-1 rounded-xl bg-ink-100/80 dark:bg-ink-900 border border-ink-200/70 dark:border-ink-700/80 self-start">
              {(['ALL', 'SERVER', 'ODC', 'ODP'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                    typeFilter === t
                      ? 'bg-white dark:bg-surface-dark-alt text-ink-800 dark:text-ink-100 shadow-xs'
                      : 'text-ink-500 dark:text-ink-400 hover:text-ink-700'
                  }`}
                >
                  {t === 'ALL' ? 'Semua' : t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Kode & Nama Node</th>
                <th className="py-3.5 px-4 font-medium">Tipe & Jalur Uplink</th>
                <th className="py-3.5 px-4 font-medium">Koordinat GPS</th>
                <th className="py-3.5 px-4 font-medium">Okupansi Port</th>
                <th className="py-3.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {(typeFilter === 'ALL' || typeFilter === 'SERVER') &&
                servers
                  .filter(
                    (s) =>
                      !search.trim() ||
                      s.kode.toLowerCase().includes(search.toLowerCase()) ||
                      s.nama.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((srv) => (
                    <tr key={`row-srv-${srv.id}`}>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-ink-800 dark:text-ink-100">
                          <span className="font-mono text-indigo-600 dark:text-indigo-400 mr-1.5">
                            {srv.kode}
                          </span>
                          {srv.nama}
                        </div>
                        <div className="text-[11px] text-ink-400 mt-0.5">{srv.alamat ?? 'Pusat Server'}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="badge-brand">SERVER / POP</span>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[11px] text-ink-500">
                        {srv.latitude}, {srv.longitude}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-ink-400">Core / Uplink Utama</td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setFlyCenter([srv.latitude, srv.longitude])}
                            className="btn-ghost py-1 px-2.5 text-[11px]"
                          >
                            Peta
                          </button>
                          {can('olt:write') && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditServerForm(srv)}
                                className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-[11px] font-medium"
                              >
                                Update
                              </button>
                              <button
                                type="button"
                                onClick={() => requestDeleteServer(srv)}
                                className="btn-danger py-1 px-2.5 text-[11px]"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}

              {filteredNodes.map((node) => {
                const pct = Math.min(100, Math.round((node.usedPorts / node.totalPorts) * 100));
                return (
                  <tr key={node.id}>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-ink-800 dark:text-ink-100">
                        <span className="font-mono text-brand-600 dark:text-brand-400 mr-1.5">
                          {node.kode}
                        </span>
                        {node.nama}
                      </div>
                      <div className="text-[11px] text-ink-400 mt-0.5">{node.address}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={node.nodeType === 'ODC' ? 'badge-brand' : 'badge-neutral'}>
                        {node.nodeType}
                      </span>{' '}
                      <span className="text-xs text-ink-600 dark:text-ink-300">
                        {node.parentKode ? `${node.parentKode} • ` : ''}
                        {node.oltKode} (PON {node.ponPort})
                      </span>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-[11px] text-ink-500">
                      {node.latitude}, {node.longitude}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="w-36 space-y-1.5">
                        <div className="flex justify-between text-[11px] tabular-nums">
                          <span>{node.usedPorts}/{node.totalPorts} Port</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-ink-100 dark:bg-ink-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 100 ? 'bg-accent-500' : pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFlyCenter([node.latitude, node.longitude])}
                          className="btn-ghost py-1 px-2.5 text-[11px]"
                        >
                          Peta
                        </button>
                        {can('olt:write') && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditNodeForm(node)}
                              className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-[11px] font-medium"
                            >
                              Update
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteNode(node)}
                              className="btn-danger py-1 px-2.5 text-[11px]"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tabel Daftar Pelanggan Terpetakan dengan Action Update & Delete */}
      <div className="surface overflow-hidden">
        <div className="p-4 border-b border-ink-100 dark:border-ink-700/80 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
            Daftar Pelanggan Terpetakan di Jalur Dropcore
          </h3>
          <span className="counter-pill">{stats.mappedCustomersCount} pelanggan</span>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="py-3.5 px-4 font-medium">Pelanggan</th>
                <th className="py-3.5 px-4 font-medium">ODP Sumber</th>
                <th className="py-3.5 px-4 font-medium">Koordinat Rumah</th>
                <th className="py-3.5 px-4 font-medium">Status Jalur</th>
                <th className="py-3.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {stats.mappedCustomers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-ink-400">
                    Belum ada pelanggan yang dipetakan koordinatnya. Klik "+ Petakan Rumah Pelanggan" di atas.
                  </td>
                </tr>
              ) : (
                stats.mappedCustomers.map((cust) => (
                  <tr key={`row-cust-${cust.id}`}>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-ink-800 dark:text-ink-100">{cust.fullName}</div>
                      <div className="text-[11px] text-ink-400 font-mono">{cust.customerCode}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-brand-600 dark:text-brand-400">
                      {cust.odpKode ?? '-'}
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-[11px] text-ink-500">
                      {cust.latitude}, {cust.longitude}
                    </td>
                    <td className="py-3.5 px-4">
                      {cust.isOnline ? (
                        <span className="badge-success">Online (Mengalir)</span>
                      ) : (
                        <span className="badge-danger">Offline / Terisolir</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (cust.latitude !== null && cust.longitude !== null) {
                              setFlyCenter([cust.latitude, cust.longitude]);
                            }
                          }}
                          className="btn-ghost py-1 px-2.5 text-[11px]"
                        >
                          Peta
                        </button>
                        {can('customer:write') && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditCustomerMap(cust)}
                              className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-[11px] font-medium"
                            >
                              Update
                            </button>
                            <button
                              type="button"
                              onClick={() => requestUnmapCustomer(cust)}
                              className="btn-danger py-1 px-2.5 text-[11px]"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Konfirmasi Hapus Modern */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/55 backdrop-blur-xs"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            className="w-full max-w-md surface p-6 shadow-2xl border border-ink-200/80 dark:border-ink-700/80 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/80 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                  />
                </svg>
              </div>

              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-ink-900 dark:text-ink-100">
                  {deleteTarget.kind === 'CUSTOMER'
                    ? 'Hapus Pemetaan Lokasi Pelanggan?'
                    : `Hapus Titik ${deleteTarget.kind === 'SERVER' ? 'Server / POP' : 'Distribusi'}?`}
                </h3>
                <p className="text-xs text-ink-500 dark:text-ink-400 mt-1 leading-relaxed">
                  Tindakan ini akan menghapus titik dan jalur kabel terkait dari peta topologi GIS.
                </p>
              </div>

              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Tutup dialog konfirmasi"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-400 hover:text-ink-700 hover:bg-ink-100 dark:hover:text-ink-200 dark:hover:bg-ink-800 transition disabled:opacity-40"
              >
                ✕
              </button>
            </div>

            <div className="surface-muted p-3.5 rounded-xl border border-ink-200/70 dark:border-ink-700/70 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-xs text-ink-800 dark:text-ink-100 truncate">
                  {deleteTarget.name}
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-ink-200/70 dark:bg-ink-800 text-ink-700 dark:text-ink-300 shrink-0">
                  {deleteTarget.code}
                </span>
              </div>
              <div className="text-[11px] text-ink-500 dark:text-ink-400">
                {deleteTarget.subtitle}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
              {deleteTarget.warningText}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-ink-100 dark:border-ink-700/80">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="btn-ghost px-4 py-2 text-xs disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void executeConfirmDelete()}
                className="btn-danger px-4 py-2 text-xs inline-flex items-center gap-2 disabled:opacity-50"
              >
                {deleting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <span>Ya, Hapus dari Peta</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}