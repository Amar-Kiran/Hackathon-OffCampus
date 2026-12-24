import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  MapPin,
  Search,
  Phone,
  Mail,
  Clock,
  Navigation,
  Building2,
  LifeBuoy,
  PackageSearch,
  AlertOctagon,
  Plus,
  Trash2,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDate } from '@/utils/format';

// Clean div icon for Leaflet (avoids missing default icon PNG issues in Vite builds)
const makePinIcon = (color = '#0f2557', selected = false) =>
  L.divIcon({
    className: '',
    html: `<div style="width:${selected ? 26 : 18}px;height:${selected ? 26 : 18}px;border-radius:9999px;background:${color};border:3px solid #fff;box-shadow:0 2px 8px rgba(15,37,87,0.4);"></div>`,
    iconSize: selected ? [26, 26] : [18, 18],
    iconAnchor: selected ? [13, 13] : [9, 9],
  });

// IIIT RGUKT RK Valley, Idupulapaya, Vempalli, Andhra Pradesh 516330
// Source: https://maps.app.goo.gl/V7mefmVQopkQNqtx7 (OpenStreetMap Node 11459879741)
const CAMPUS_CENTER: [number, number] = [14.33571, 78.53841];
const MAIN_GATE: [number, number] = [14.33489, 78.53542];
const GOOGLE_MAPS_LINK = 'https://maps.app.goo.gl/V7mefmVQopkQNqtx7';

function MapRecenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, 17, { animate: true });
  }, [center, map]);
  return null;
}

const STREET_TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL?.toString().trim() ||
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

// Free high-resolution satellite imagery (Esri World Imagery, no API key required)
const SATELLITE_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SATELLITE_LABELS_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

export function CampusServicesPage({
  canManage = false,
  initialTab = 'map',
}: {
  canManage?: boolean;
  initialTab?: 'map' | 'services' | 'directory' | 'lostfound' | 'emergency';
}) {
  const { persona } = useRole();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [tab, setTab] = useState<'map' | 'services' | 'directory' | 'lostfound' | 'emergency'>(initialTab);
  const [mapStyle, setMapStyle] = useState<'satellite' | 'street'>('satellite');
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [locSearch, setLocSearch] = useState('');
  const [locCategory, setLocCategory] = useState('');
  const [selectedLocId, setSelectedLocId] = useState<string | null>(null);
  const [dirSearch, setDirSearch] = useState('');
  const [dirCategory, setDirCategory] = useState('');
  const [lfOpen, setLfOpen] = useState(false);
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [dirModalOpen, setDirModalOpen] = useState(false);

  const [lfForm, setLfForm] = useState({
    type: 'LOST' as 'LOST' | 'FOUND',
    title: '',
    description: '',
    category: 'Electronics',
    location: '',
    itemDate: new Date().toISOString().slice(0, 10),
    contactName: persona?.displayName || 'Student',
    contactPhone: '',
    contactEmail: '',
  });

  const [locForm, setLocForm] = useState({
    name: '',
    category: 'Academic',
    building: '',
    floor: '',
    description: '',
    landmarks: '',
    latitude: 14.33571,
    longitude: 78.53841,
    routeHint: 'From Main Gate → Follow central campus road.',
  });

  const [dirForm, setDirForm] = useState({
    name: '',
    category: 'Administrative' as 'Administrative' | 'Academic' | 'Facility',
    building: '',
    floor: '',
    roomNumber: '',
    phone: '',
    email: '',
    workingHours: 'Mon–Fri: 9:00 AM – 5:00 PM',
    inCharge: '',
    description: '',
  });

  const locationsQuery = useQuery({
    queryKey: ['campus-locations', locSearch, locCategory],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (locSearch) p.set('search', locSearch);
      if (locCategory) p.set('category', locCategory);
      return (await api.get(`/campus/locations?${p.toString()}`)).data.data;
    },
  });

  const servicesQuery = useQuery({
    queryKey: ['campus-services'],
    queryFn: async () => (await api.get('/campus/services')).data.data,
  });

  const directoryQuery = useQuery({
    queryKey: ['campus-directory', dirSearch, dirCategory],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (dirSearch) p.set('search', dirSearch);
      if (dirCategory) p.set('category', dirCategory);
      return (await api.get(`/campus/directory?${p.toString()}`)).data.data;
    },
  });

  const lostFoundQuery = useQuery({
    queryKey: ['campus-lost-found'],
    queryFn: async () => (await api.get('/campus/lost-found')).data.data,
  });

  const emergencyQuery = useQuery({
    queryKey: ['campus-emergency'],
    queryFn: async () => (await api.get('/campus/emergency-contacts')).data.data,
  });

  const addLfMutation = useMutation({
    mutationFn: async () => (await api.post('/campus/lost-found', { ...lfForm, reportedById: persona?.userId })).data,
    onSuccess: (res) => {
      notify(res.message || 'Report submitted!', 'success');
      setLfOpen(false);
      queryClient.invalidateQueries({ queryKey: ['campus-lost-found'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const addLocMutation = useMutation({
    mutationFn: async () => (await api.post('/campus/locations', { ...locForm, facilities: ['Campus Access'] })).data,
    onSuccess: () => {
      notify('Campus location added.', 'success');
      setLocModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['campus-locations'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deleteLocMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/campus/locations/${id}`)).data,
    onSuccess: () => {
      notify('Location removed.', 'info');
      queryClient.invalidateQueries({ queryKey: ['campus-locations'] });
    },
  });

  const addDirMutation = useMutation({
    mutationFn: async () => (await api.post('/campus/directory', dirForm)).data,
    onSuccess: () => {
      notify('Directory entry added.', 'success');
      setDirModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['campus-directory'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deleteDirMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/campus/directory/${id}`)).data,
    onSuccess: () => {
      notify('Directory entry removed.', 'info');
      queryClient.invalidateQueries({ queryKey: ['campus-directory'] });
    },
  });

  const locations = locationsQuery.data || [];
  const selectedLoc = useMemo(
    () => locations.find((l: any) => l.id === selectedLocId) || locations[0] || null,
    [locations, selectedLocId]
  );

  const mapCenter: [number, number] = selectedLoc
    ? [selectedLoc.latitude, selectedLoc.longitude]
    : CAMPUS_CENTER;

  const locateOnMap = (name: string) => {
    setTab('map');
    const match = locations.find(
      (l: any) =>
        l.name.toLowerCase().includes(name.toLowerCase()) ||
        l.building.toLowerCase().includes(name.toLowerCase())
    );
    if (match) setSelectedLocId(match.id);
  };

  if (locationsQuery.isLoading || servicesQuery.isLoading) {
    return <LoadingState message="Loading campus guide & services..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Guide, Directory & Services"
        description="Interactive map (demo coordinates), departments directory, campus services, Lost & Found, and 24/7 emergency contacts."
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'map', label: 'Smart Campus Map', icon: MapPin },
          { id: 'services', label: 'Campus Services', icon: LifeBuoy },
          { id: 'directory', label: 'Department Directory', icon: Building2 },
          { id: 'lostfound', label: 'Lost & Found', icon: PackageSearch },
          { id: 'emergency', label: 'Emergency Contacts', icon: AlertOctagon },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${
                active
                  ? 'border-navy-900 bg-navy-900 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: INTERACTIVE MAP */}
      {tab === 'map' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={locSearch}
                  onChange={(e) => setLocSearch(e.target.value)}
                  placeholder="Search blocks, labs, library, canteen..."
                  className="pl-9"
                />
              </div>
              <Select value={locCategory} onChange={(e) => setLocCategory(e.target.value)} className="w-40">
                <option value="">All Places</option>
                {['Department', 'Library', 'Administration', 'Auditorium', 'Hostel', 'Canteen', 'Medical', 'Sports', 'Laboratory', 'Parking'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
            {canManage && (
              <Button size="sm" onClick={() => setLocModalOpen(true)}>
                <Plus className="h-4 w-4" /> Add Location
              </Button>
            )}
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {/* Searchable List */}
            <Card className="max-h-[540px] overflow-y-auto p-3 space-y-2">
              {locations.map((loc: any) => {
                const isSel = selectedLoc?.id === loc.id;
                return (
                  <div
                    key={loc.id}
                    onClick={() => setSelectedLocId(loc.id)}
                    className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                      isSel ? 'border-navy-600 bg-navy-50/70' : 'border-slate-100 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-navy-700">{loc.category}</span>
                        <p className="text-sm font-bold text-slate-900">{loc.name}</p>
                        <p className="text-[11px] text-slate-500">{loc.building} · {loc.floor || 'Ground'}</p>
                      </div>
                      {canManage && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteLocMutation.mutate(loc.id);
                          }}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>

            {/* Leaflet Map + Selected Details */}
            <div className="space-y-4 lg:col-span-2">
              <Card className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-2.5">
                  <div className="text-xs font-semibold text-slate-700">
                    IIIT RGUKT RK Valley · Idupulapaya, AP 516330
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMapStyle('satellite')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        mapStyle === 'satellite'
                          ? 'bg-navy-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Satellite
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapStyle('street')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        mapStyle === 'street'
                          ? 'bg-navy-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Street
                    </button>
                    <a
                      href={GOOGLE_MAPS_LINK}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-50"
                    >
                      Open Google Maps ↗
                    </a>
                  </div>
                </div>
                <div className="h-[400px] w-full">
                  <MapContainer center={mapCenter} zoom={17} maxZoom={19} style={{ height: '100%', width: '100%' }}>
                    {mapStyle === 'satellite' ? (
                      <>
                        <TileLayer
                          key="esri-sat"
                          attribution="Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
                          url={SATELLITE_TILE_URL}
                          maxZoom={19}
                        />
                        <TileLayer
                          key="esri-labels"
                          url={SATELLITE_LABELS_URL}
                          maxZoom={19}
                          opacity={0.85}
                        />
                      </>
                    ) : (
                      <TileLayer
                        key="osm-street"
                        attribution="&copy; OpenStreetMap contributors"
                        url={STREET_TILE_URL}
                        maxZoom={19}
                      />
                    )}
                    <MapRecenter center={mapCenter} />
                    <Marker position={MAIN_GATE} icon={makePinIcon('#10b981', false)}>
                      <Popup><strong>IIIT RK Valley — Main Gate</strong><br />Route starting point</Popup>
                    </Marker>
                    {locations.map((loc: any) => {
                      const isSel = selectedLoc?.id === loc.id;
                      return (
                        <Marker
                          key={loc.id}
                          position={[loc.latitude, loc.longitude]}
                          icon={makePinIcon(isSel ? '#f43f5e' : '#38bdf8', isSel)}
                          eventHandlers={{ click: () => setSelectedLocId(loc.id) }}
                        >
                          <Popup>
                            <strong>{loc.name}</strong><br />
                            {loc.building} ({loc.floor})<br />
                            <span style={{ fontSize: 11 }}>{loc.description}</span>
                          </Popup>
                        </Marker>
                      );
                    })}
                    {selectedLoc && (
                      <Polyline
                        positions={[MAIN_GATE, [selectedLoc.latitude, selectedLoc.longitude]]}
                        pathOptions={{ color: '#38bdf8', weight: 3.5, dashArray: '6 8' }}
                      />
                    )}
                  </MapContainer>
                </div>
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
                  Satellite imagery centered on <strong>IIIT RGUKT RK Valley (14.33571°N, 78.53841°E)</strong>. Individual building pins are approximate and can be fine-tuned by Admin.
                </div>
              </Card>

              {selectedLoc && (
                <Card className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-bold text-navy-900">
                        {selectedLoc.category}
                      </span>
                      <h3 className="mt-1.5 text-lg font-bold text-slate-900">{selectedLoc.name}</h3>
                      <p className="text-xs text-slate-500">
                        {selectedLoc.building} · {selectedLoc.floor} · Landmark: {selectedLoc.landmarks || 'Campus Center'}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-700">{selectedLoc.description}</p>
                  {selectedLoc.routeHint && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                      <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                      <span><strong>Suggested Route:</strong> {selectedLoc.routeHint}</span>
                    </div>
                  )}
                  {selectedLoc.facilities?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {selectedLoc.facilities.map((f: string) => (
                        <span key={f} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {f}
                        </span>
                      ))}
                    </div>
                  )}
                </Card>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SERVICES */}
      {tab === 'services' && (
        <div className="grid gap-5 md:grid-cols-2">
          {(servicesQuery.data || []).map((s: any) => (
            <Card key={s.id} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-bold text-navy-900">
                    {s.category}
                  </span>
                  <h3 className="mt-1.5 text-lg font-bold text-slate-900">{s.name}</h3>
                </div>
                <Button size="sm" variant="outline" onClick={() => locateOnMap(s.name)}>
                  <MapPin className="h-3.5 w-3.5" /> Locate
                </Button>
              </div>
              <p className="mt-2 text-xs text-slate-600">{s.description}</p>
              <div className="mt-4 space-y-1.5 text-xs text-slate-700">
                <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-navy-700" /> {s.location}</p>
                <p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5 text-navy-700" /> {s.workingHours}</p>
                {s.contactName && <p><strong>Contact:</strong> {s.contactName}</p>}
                <div className="flex flex-wrap gap-3 pt-1">
                  {s.phone && (
                    <a href={`tel:${s.phone}`} className="inline-flex items-center gap-1 font-semibold text-navy-700 hover:underline">
                      <Phone className="h-3.5 w-3.5" /> {s.phone}
                    </a>
                  )}
                  {s.email && (
                    <a href={`mailto:${s.email}`} className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline">
                      <Mail className="h-3.5 w-3.5" /> {s.email}
                    </a>
                  )}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                {(s.facilities || []).map((f: string) => (
                  <span key={f} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {f}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* TAB 3: DIRECTORY */}
      {tab === 'directory' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="Search office, department, in-charge..."
                  className="pl-9"
                />
              </div>
              <Select value={dirCategory} onChange={(e) => setDirCategory(e.target.value)} className="w-44">
                <option value="">All Categories</option>
                <option value="Administrative">Administrative</option>
                <option value="Academic">Academic</option>
                <option value="Facility">Facility</option>
              </Select>
            </div>
            {canManage && (
              <Button size="sm" onClick={() => setDirModalOpen(true)}>
                <Plus className="h-4 w-4" /> Add Directory Entry
              </Button>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(directoryQuery.data || []).map((d: any) => (
              <Card key={d.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                      {d.category}
                    </span>
                    {canManage && (
                      <button onClick={() => deleteDirMutation.mutate(d.id)} className="text-rose-500 hover:text-rose-700">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <h4 className="mt-2 text-sm font-bold text-slate-900">{d.name}</h4>
                  <p className="mt-0.5 text-xs text-slate-500">{d.building} · {d.floor} · {d.roomNumber}</p>
                  <p className="mt-2 text-xs text-slate-600">{d.description}</p>
                  <p className="mt-2 text-[11px] text-slate-700">
                    <strong>In-charge:</strong> {d.inCharge}
                  </p>
                  <p className="text-[11px] text-slate-500">{d.workingHours}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5 text-xs">
                  {d.phone && (
                    <a href={`tel:${d.phone}`} className="inline-flex items-center gap-1 font-semibold text-navy-700 hover:underline">
                      <Phone className="h-3 w-3" /> Call
                    </a>
                  )}
                  {d.email && (
                    <a href={`mailto:${d.email}`} className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline">
                      <Mail className="h-3 w-3" /> Email
                    </a>
                  )}
                  <button
                    onClick={() => locateOnMap(d.building)}
                    className="ml-auto inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-navy-900"
                  >
                    <MapPin className="h-3 w-3" /> Map
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: LOST & FOUND */}
      {tab === 'lostfound' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600">Report missing belongings or list items deposited at campus offices.</p>
            <Button size="sm" onClick={() => setLfOpen(true)}>
              <Plus className="h-4 w-4" /> Report Lost / Found Item
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(lostFoundQuery.data || []).map((item: any) => (
              <Card key={item.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge status={item.type} />
                  <span className="text-[11px] text-slate-400">{formatDate(item.itemDate)}</span>
                </div>
                <h4 className="mt-2 text-sm font-bold text-slate-900">{item.title}</h4>
                <p className="mt-1 text-xs text-slate-600">{item.description}</p>
                <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                  <p><strong>Location:</strong> {item.location}</p>
                  <p><strong>Contact:</strong> {item.contactName} {item.contactPhone && `· ${item.contactPhone}`}</p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: EMERGENCY CONTACTS */}
      {tab === 'emergency' && (
        <div className="grid gap-4 md:grid-cols-2">
          {(emergencyQuery.data || []).map((em: any) => (
            <Card key={em.id} className="border-l-4 border-l-rose-600 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                    {em.category} · {em.available}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-slate-900">{em.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">{em.description}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-sm font-bold text-navy-900">
                <a href={`tel:${em.phone}`} className="inline-flex items-center gap-1.5 hover:underline">
                  <Phone className="h-4 w-4 text-rose-600" /> {em.phone}
                </a>
                {em.altPhone && (
                  <a href={`tel:${em.altPhone}`} className="text-xs font-semibold text-slate-600 hover:underline">
                    Alt: {em.altPhone}
                  </a>
                )}
              </div>
              {em.location && <p className="mt-1 text-[11px] text-slate-500">Location: {em.location}</p>}
            </Card>
          ))}
        </div>
      )}

      {/* Modals */}
      <Modal open={lfOpen} onClose={() => setLfOpen(false)} title="Report Lost or Found Item">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Type</Label>
              <Select value={lfForm.type} onChange={(e) => setLfForm({ ...lfForm, type: e.target.value as any })}>
                <option value="LOST">Lost Item</option>
                <option value="FOUND">Found Item</option>
              </Select>
            </div>
            <div>
              <Label>Date</Label>
              <Input type="date" value={lfForm.itemDate} onChange={(e) => setLfForm({ ...lfForm, itemDate: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Item Name *</Label>
            <Input value={lfForm.title} onChange={(e) => setLfForm({ ...lfForm, title: e.target.value })} />
          </div>
          <div>
            <Label>Description *</Label>
            <Textarea rows={2} value={lfForm.description} onChange={(e) => setLfForm({ ...lfForm, description: e.target.value })} />
          </div>
          <div>
            <Label>Location *</Label>
            <Input value={lfForm.location} onChange={(e) => setLfForm({ ...lfForm, location: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Contact Name *</Label>
              <Input value={lfForm.contactName} onChange={(e) => setLfForm({ ...lfForm, contactName: e.target.value })} />
            </div>
            <div>
              <Label>Contact Phone</Label>
              <Input value={lfForm.contactPhone} onChange={(e) => setLfForm({ ...lfForm, contactPhone: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setLfOpen(false)}>Cancel</Button>
            <Button onClick={() => addLfMutation.mutate()} disabled={addLfMutation.isPending}>Submit Report</Button>
          </div>
        </div>
      </Modal>

      <Modal open={locModalOpen} onClose={() => setLocModalOpen(false)} title="Add Campus Location">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Name *</Label><Input value={locForm.name} onChange={(e) => setLocForm({ ...locForm, name: e.target.value })} /></div>
            <div><Label>Category</Label><Input value={locForm.category} onChange={(e) => setLocForm({ ...locForm, category: e.target.value })} /></div>
            <div><Label>Building *</Label><Input value={locForm.building} onChange={(e) => setLocForm({ ...locForm, building: e.target.value })} /></div>
            <div><Label>Floor</Label><Input value={locForm.floor} onChange={(e) => setLocForm({ ...locForm, floor: e.target.value })} /></div>
            <div><Label>Latitude</Label><Input type="number" step="0.0001" value={locForm.latitude} onChange={(e) => setLocForm({ ...locForm, latitude: Number(e.target.value) })} /></div>
            <div><Label>Longitude</Label><Input type="number" step="0.0001" value={locForm.longitude} onChange={(e) => setLocForm({ ...locForm, longitude: Number(e.target.value) })} /></div>
          </div>
          <div><Label>Description *</Label><Textarea rows={2} value={locForm.description} onChange={(e) => setLocForm({ ...locForm, description: e.target.value })} /></div>
          <div><Label>Suggested Route Hint</Label><Input value={locForm.routeHint} onChange={(e) => setLocForm({ ...locForm, routeHint: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setLocModalOpen(false)}>Cancel</Button>
            <Button onClick={() => addLocMutation.mutate()}>Add Location</Button>
          </div>
        </div>
      </Modal>

      <Modal open={dirModalOpen} onClose={() => setDirModalOpen(false)} title="Add Directory Entry">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Office / Dept Name *</Label><Input value={dirForm.name} onChange={(e) => setDirForm({ ...dirForm, name: e.target.value })} /></div>
            <div>
              <Label>Category</Label>
              <Select value={dirForm.category} onChange={(e) => setDirForm({ ...dirForm, category: e.target.value as any })}>
                <option value="Administrative">Administrative</option>
                <option value="Academic">Academic</option>
                <option value="Facility">Facility</option>
              </Select>
            </div>
            <div><Label>Building *</Label><Input value={dirForm.building} onChange={(e) => setDirForm({ ...dirForm, building: e.target.value })} /></div>
            <div><Label>Room Number</Label><Input value={dirForm.roomNumber} onChange={(e) => setDirForm({ ...dirForm, roomNumber: e.target.value })} /></div>
            <div><Label>In-Charge *</Label><Input value={dirForm.inCharge} onChange={(e) => setDirForm({ ...dirForm, inCharge: e.target.value })} /></div>
            <div><Label>Working Hours *</Label><Input value={dirForm.workingHours} onChange={(e) => setDirForm({ ...dirForm, workingHours: e.target.value })} /></div>
            <div><Label>Phone</Label><Input value={dirForm.phone} onChange={(e) => setDirForm({ ...dirForm, phone: e.target.value })} /></div>
            <div><Label>Email</Label><Input value={dirForm.email} onChange={(e) => setDirForm({ ...dirForm, email: e.target.value })} /></div>
          </div>
          <div><Label>Description *</Label><Textarea rows={2} value={dirForm.description} onChange={(e) => setDirForm({ ...dirForm, description: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDirModalOpen(false)}>Cancel</Button>
            <Button onClick={() => addDirMutation.mutate()}>Save Entry</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
