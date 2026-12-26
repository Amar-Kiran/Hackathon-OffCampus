import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Polygon, useMap, useMapEvents } from 'react-leaflet';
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
  LocateFixed,
  Pencil,
  CheckCircle2,
  Route as RouteIcon,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDate } from '@/utils/format';
import {
  CAMPUS_CENTER,
  computeCampusRoute,
  DEFAULT_CAMPUS_BOUNDS,
  isPointInsidePolygon,
  MAIN_GATE_POINT,
  NavPoint,
  PathwaySegment,
} from './campusNavigation';

const CAMPUS_CATEGORIES: Array<{ key: string; label: string; color: string }> = [
  { key: 'Academic', label: 'Academic Buildings', color: '#2563eb' },
  { key: 'Hostel', label: 'Hostels', color: '#7c3aed' },
  { key: 'Library', label: 'Library', color: '#0891b2' },
  { key: 'Administration', label: 'Administrative', color: '#0f2557' },
  { key: 'Food', label: 'Food Facilities', color: '#ea580c' },
  { key: 'Sports', label: 'Sports Facilities', color: '#16a34a' },
  { key: 'Medical', label: 'Medical Facilities', color: '#dc2626' },
  { key: 'Other', label: 'Other Facilities', color: '#475569' },
];

const getCategoryColor = (category: string) =>
  CAMPUS_CATEGORIES.find((c) => c.key.toLowerCase() === (category || '').toLowerCase())?.color || '#475569';

// Clean div icon for Leaflet (avoids missing default icon PNG issues in Vite builds)
const makePinIcon = (color = '#0f2557', selected = false) =>
  L.divIcon({
    className: '',
    html: `<div style="width:${selected ? 26 : 18}px;height:${selected ? 26 : 18}px;border-radius:9999px;background:${color};border:3px solid #fff;box-shadow:0 2px 8px rgba(15,37,87,0.4);"></div>`,
    iconSize: selected ? [26, 26] : [18, 18],
    iconAnchor: selected ? [13, 13] : [9, 9],
  });

// IIIT RGUKT RK Valley, Idupulapaya, Vempalli, Andhra Pradesh 516330
const MAIN_GATE_STORAGE_KEY = 'campus360_main_gate_coords';

function MapClickPicker({
  active,
  onPick,
}: {
  active: boolean;
  onPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (!active) return;
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

function MapRecenter({
  center,
  routePoints,
  gpsFocus,
}: {
  center: [number, number];
  routePoints?: [number, number][];
  gpsFocus?: { lat: number; lng: number; tick: number } | null;
}) {
  const map = useMap();
  const lastTickRef = React.useRef(0);
  useEffect(() => {
    if (gpsFocus && gpsFocus.tick > lastTickRef.current) {
      lastTickRef.current = gpsFocus.tick;
      map.setView([gpsFocus.lat, gpsFocus.lng], 18, { animate: true });
      return;
    }
    if (routePoints && routePoints.length > 1) {
      map.fitBounds(L.latLngBounds(routePoints), { padding: [45, 45], maxZoom: 18, animate: true });
    } else {
      map.setView(center, 16, { animate: true });
    }
  }, [center, routePoints, gpsFocus, map]);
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
  const [fromLocId, setFromLocId] = useState<string>('gate');
  const [mainGateCoords, setMainGateCoords] = useState<{ lat: number; lng: number }>(() => {
    try {
      const saved = localStorage.getItem(MAIN_GATE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return { lat: MAIN_GATE_POINT.lat, lng: MAIN_GATE_POINT.lng };
  });
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number; accuracy: number; insideCampus: boolean; manual?: boolean } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [gpsFocusTick, setGpsFocusTick] = useState(0);
  const [locating, setLocating] = useState(false);
  const [dirSearch, setDirSearch] = useState('');
  const [dirCategory, setDirCategory] = useState('');
  const [lfOpen, setLfOpen] = useState(false);
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [pickingOnMap, setPickingOnMap] = useState(false);
  const [editingLocId, setEditingLocId] = useState<string | null>(null);
  const [pathwayModalOpen, setPathwayModalOpen] = useState(false);
  const [editingPathwayId, setEditingPathwayId] = useState<string | null>(null);
  const [pathwayForm, setPathwayForm] = useState({ name: '', pointsText: '' });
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
    latitude: 14.335706,
    longitude: 78.538408,
    entranceLat: '' as string | number,
    entranceLng: '' as string | number,
    isVerified: true,
    routeHint: '',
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

  const boundaryQuery = useQuery({
    queryKey: ['campus-boundary'],
    queryFn: async () => (await api.get('/campus/boundary')).data.data,
  });

  const pathwaysQuery = useQuery({
    queryKey: ['campus-pathways'],
    queryFn: async () => (await api.get('/campus/pathways')).data.data,
  });

  const allLocationsQuery = useQuery({
    queryKey: ['campus-locations-all'],
    queryFn: async () => (await api.get('/campus/locations')).data.data,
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

  const saveLocMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...locForm,
        entranceLat: locForm.entranceLat === '' ? null : Number(locForm.entranceLat),
        entranceLng: locForm.entranceLng === '' ? null : Number(locForm.entranceLng),
        facilities: ['Campus Access'],
      };
      if (editingLocId) {
        return (await api.put(`/campus/locations/${editingLocId}`, payload)).data;
      }
      return (await api.post('/campus/locations', payload)).data;
    },
    onSuccess: (res) => {
      notify(res.message || (editingLocId ? 'Campus location updated.' : 'Campus location added.'), 'success');
      setLocModalOpen(false);
      setEditingLocId(null);
      queryClient.invalidateQueries({ queryKey: ['campus-locations'] });
      queryClient.invalidateQueries({ queryKey: ['campus-locations-all'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const verifyLocMutation = useMutation({
    mutationFn: async ({ id, isVerified }: { id: string; isVerified: boolean }) =>
      (await api.patch(`/campus/locations/${id}/verify`, { isVerified })).data,
    onSuccess: (res) => {
      notify(res.message || 'Verification updated.', 'success');
      queryClient.invalidateQueries({ queryKey: ['campus-locations'] });
      queryClient.invalidateQueries({ queryKey: ['campus-locations-all'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deleteLocMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/campus/locations/${id}`)).data,
    onSuccess: () => {
      notify('Location removed.', 'info');
      queryClient.invalidateQueries({ queryKey: ['campus-locations'] });
      queryClient.invalidateQueries({ queryKey: ['campus-locations-all'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const savePathwayMutation = useMutation({
    mutationFn: async () => {
      const points = pathwayForm.pointsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [latStr, lngStr] = line.split(',').map((s) => s.trim());
          return [Number(latStr), Number(lngStr)] as [number, number];
        });
      if (points.length < 2 || points.some(([la, ln]) => Number.isNaN(la) || Number.isNaN(ln))) {
        throw new Error('Enter at least 2 valid "lat, lng" lines.');
      }
      if (editingPathwayId) {
        return (await api.put(`/campus/pathways/${editingPathwayId}`, { name: pathwayForm.name, points })).data;
      }
      return (await api.post('/campus/pathways', { name: pathwayForm.name, points, isVerified: true })).data;
    },
    onSuccess: (res) => {
      notify(res.message || 'Pathway saved.', 'success');
      setEditingPathwayId(null);
      setPathwayForm({ name: '', pointsText: '' });
      queryClient.invalidateQueries({ queryKey: ['campus-pathways'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deletePathwayMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/campus/pathways/${id}`)).data,
    onSuccess: () => {
      notify('Pathway deleted.', 'info');
      queryClient.invalidateQueries({ queryKey: ['campus-pathways'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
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

  const rawLocations: any[] = locationsQuery.data || [];
  const locations = useMemo(
    () => (canManage ? rawLocations : rawLocations.filter((l) => l.isVerified !== false)),
    [rawLocations, canManage]
  );

  const selectedLoc = useMemo(
    () => locations.find((l: any) => l.id === selectedLocId) || locations[0] || null,
    [locations, selectedLocId]
  );

  const rawAllLocations: any[] = allLocationsQuery.data || rawLocations;
  const allLocations = useMemo(
    () => (canManage ? rawAllLocations : rawAllLocations.filter((l) => l.isVerified !== false)),
    [rawAllLocations, canManage]
  );

  const boundaryPolygon: Array<[number, number]> = boundaryQuery.data?.polygon || [];
  const campusBoundsObj = boundaryQuery.data?.bounds || DEFAULT_CAMPUS_BOUNDS;
  const maxCampusBounds: [[number, number], [number, number]] = useMemo(
    () => [
      [campusBoundsObj.minLat - 0.0012, campusBoundsObj.minLng - 0.0015],
      [campusBoundsObj.maxLat + 0.0012, campusBoundsObj.maxLng + 0.0015],
    ],
    [campusBoundsObj]
  );
  const pathways: PathwaySegment[] = pathwaysQuery.data || [];

  const fromPoint: NavPoint = useMemo(() => {
    if (fromLocId === 'my-location' && userCoords) {
      return {
        id: 'my-location',
        label: 'My Current Location (GPS)',
        lat: userCoords.lat,
        lng: userCoords.lng,
      };
    }
    if (fromLocId === 'gate') {
      return { ...MAIN_GATE_POINT, lat: mainGateCoords.lat, lng: mainGateCoords.lng };
    }
    const found = allLocations.find((l: any) => l.id === fromLocId);
    if (!found) return { ...MAIN_GATE_POINT, lat: mainGateCoords.lat, lng: mainGateCoords.lng };
    return {
      id: found.id,
      label: found.name,
      lat: found.latitude,
      lng: found.longitude,
      entranceLat: found.entranceLat,
      entranceLng: found.entranceLng,
      isVerified: found.isVerified,
    };
  }, [fromLocId, userCoords, mainGateCoords, allLocations]);

  const requestMyLocation = () => {
    if (!('geolocation' in navigator)) {
      const msg = 'Geolocation is not supported by your browser.';
      setLocationError(msg);
      notify(msg, 'error');
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy);
        const insideCampus = isPointInsidePolygon(lat, lng, boundaryPolygon);

        setUserCoords({
          lat,
          lng,
          accuracy: acc,
          insideCampus,
          manual: false,
        });
        setFromLocId('my-location');
        setLocating(false);

        if (insideCampus) {
          setGpsFocusTick((t) => t + 1);
          notify(`GPS location locked (±${acc} m) inside campus.`, 'success');
        } else {
          notify(
            `Location detected (±${acc} m), but you are outside the IIIT RGUKT RK Valley campus boundary.`,
            'info'
          );
        }
      },
      (err) => {
        setLocating(false);
        let msg = 'Unable to retrieve your current location.';
        if (err.code === err.PERMISSION_DENIED) {
          msg =
            'Location permission denied. To enable it: click the lock/tune icon in your browser address bar → Site settings → Allow Location, then click "Use My Location" again.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg =
            'Location information is unavailable. Ensure device GPS / Location Services are turned on and try again.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Location request timed out. Please move to an open area or retry "Use My Location".';
        }
        setLocationError(msg);
        notify(msg, 'error');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const googleMapsUrl = useMemo(() => {
    if (selectedLoc) {
      return `https://www.google.com/maps/dir/?api=1&origin=${fromPoint.lat},${fromPoint.lng}&destination=${selectedLoc.latitude},${selectedLoc.longitude}&travelmode=walking`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${CAMPUS_CENTER[0]},${CAMPUS_CENTER[1]}`;
  }, [fromPoint, selectedLoc]);

  const activeRoute = useMemo(() => {
    if (!selectedLoc) return null;
    const toPoint: NavPoint = {
      id: selectedLoc.id,
      label: selectedLoc.name,
      lat: selectedLoc.latitude,
      lng: selectedLoc.longitude,
      entranceLat: selectedLoc.entranceLat,
      entranceLng: selectedLoc.entranceLng,
      isVerified: selectedLoc.isVerified,
    };
    return computeCampusRoute(fromPoint, toPoint, pathways, boundaryPolygon);
  }, [fromPoint, selectedLoc, pathways, boundaryPolygon]);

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
              <Select value={locCategory} onChange={(e) => setLocCategory(e.target.value)} className="w-44">
                <option value="">All Categories</option>
                {CAMPUS_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </Select>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-600">From:</span>
                <Select
                  value={fromLocId}
                  onChange={(e) => setFromLocId(e.target.value)}
                  className="w-48"
                  aria-label="Navigate from starting point"
                >
                  <option value="gate">Main Gate 1</option>
                  {userCoords && <option value="my-location">My Current Location (GPS)</option>}
                  {allLocations.map((l: any) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-600">To:</span>
                <Select
                  value={selectedLoc?.id || ''}
                  onChange={(e) => setSelectedLocId(e.target.value)}
                  className="w-48"
                  aria-label="Navigate to destination block"
                >
                  {allLocations.map((l: any) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              </div>
              <Button
                type="button"
                size="sm"
                variant={fromLocId === 'my-location' ? 'primary' : 'outline'}
                onClick={requestMyLocation}
                disabled={locating}
              >
                <LocateFixed className="h-4 w-4" />
                {locating ? 'Locating...' : 'Use My Location'}
              </Button>
            </div>
            {canManage && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingPathwayId(null);
                    setPathwayForm({ name: '', pointsText: '' });
                    setPathwayModalOpen(true);
                  }}
                >
                  <RouteIcon className="h-4 w-4" /> Manage Pathways
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingLocId(null);
                    setLocForm({
                      name: '',
                      category: 'Academic',
                      building: '',
                      floor: '',
                      description: '',
                      landmarks: '',
                      latitude: 14.335706,
                      longitude: 78.538408,
                      entranceLat: '',
                      entranceLng: '',
                      isVerified: true,
                      routeHint: '',
                    });
                    setLocModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" /> Add Location
                </Button>
              </div>
            )}
          </div>

          {/* Category Filter Chips with Marker Color Legend */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLocCategory('')}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                locCategory === ''
                  ? 'border-navy-900 bg-navy-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              All ({allLocations.length})
            </button>
            {CAMPUS_CATEGORIES.map((c) => {
              const active = locCategory.toLowerCase() === c.key.toLowerCase();
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setLocCategory(active ? '' : c.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-navy-900 bg-navy-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
                  {c.label}
                </button>
              );
            })}
          </div>

          {locationError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-900">
              <strong>Location Access Issue:</strong> {locationError}
            </div>
          )}

          {userCoords && (
            <div
              className={`rounded-xl border px-3.5 py-2 text-xs ${
                userCoords.insideCampus
                  ? 'border-blue-200 bg-blue-50 text-blue-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              {userCoords.insideCampus ? (
                <span>
                  <strong>My Location (Blue Pin):</strong> Inside IIIT RGUKT RK Valley campus ({userCoords.lat.toFixed(5)}, {userCoords.lng.toFixed(5)} · Accuracy: ±{userCoords.accuracy} m).
                </span>
              ) : (
                <span>
                  <strong>Outside Campus Boundary:</strong> Your detected location ({userCoords.lat.toFixed(5)}, {userCoords.lng.toFixed(5)} · Accuracy: ±{userCoords.accuracy} m) is outside the official IIIT RGUKT RK Valley campus boundary. Internal campus navigation is only available from inside the campus.
                </span>
              )}
            </div>
          )}

          {pickingOnMap && (
            <div className="flex items-center justify-between rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs text-sky-900">
              <span><strong>Map Picker Active:</strong> Click anywhere on the campus map to set the location coordinates.</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setPickingOnMap(false);
                  setLocModalOpen(true);
                }}
              >
                Cancel
              </Button>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-3">
            {/* Searchable List */}
            <Card className="max-h-[540px] overflow-y-auto p-3 space-y-2">
              {locations.map((loc: any) => {
                const isSel = selectedLoc?.id === loc.id;
                const catColor = getCategoryColor(loc.category);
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
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: catColor }} />
                          <span className="text-[10px] font-bold uppercase text-navy-700">{loc.category}</span>
                          {loc.isVerified === false && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                              Unverified
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-slate-900">{loc.name}</p>
                        <p className="text-[11px] text-slate-500">{loc.building} · {loc.floor || 'Ground'}</p>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1.5">
                          <button
                            title={loc.isVerified === false ? 'Verify & Approve' : 'Verified'}
                            onClick={(e) => {
                              e.stopPropagation();
                              verifyLocMutation.mutate({ id: loc.id, isVerified: loc.isVerified === false });
                            }}
                            className={loc.isVerified === false ? 'text-amber-500 hover:text-emerald-600' : 'text-emerald-600 hover:text-slate-500'}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            title="Edit Location"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingLocId(loc.id);
                              setLocForm({
                                name: loc.name || '',
                                category: loc.category || 'Academic',
                                building: loc.building || '',
                                floor: loc.floor || '',
                                description: loc.description || '',
                                landmarks: loc.landmarks || '',
                                latitude: loc.latitude,
                                longitude: loc.longitude,
                                entranceLat: loc.entranceLat ?? '',
                                entranceLng: loc.entranceLng ?? '',
                                isVerified: loc.isVerified !== false,
                                routeHint: loc.routeHint || '',
                              });
                              setLocModalOpen(true);
                            }}
                            className="text-slate-500 hover:text-navy-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            title="Delete Location"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteLocMutation.mutate(loc.id);
                            }}
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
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
                      href={googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-50"
                    >
                      Open Google Maps ↗
                    </a>
                  </div>
                </div>
                <div className="h-[420px] w-full">
                  <MapContainer
                    center={CAMPUS_CENTER}
                    zoom={16}
                    minZoom={15}
                    maxZoom={19}
                    maxBounds={maxCampusBounds}
                    maxBoundsViscosity={1.0}
                    style={{ height: '100%', width: '100%' }}
                  >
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
                    <MapRecenter
                      center={mapCenter}
                      routePoints={activeRoute?.points}
                      gpsFocus={userCoords?.insideCampus ? { lat: userCoords.lat, lng: userCoords.lng, tick: gpsFocusTick } : null}
                    />
                    <MapClickPicker
                      active={pickingOnMap}
                      onPick={(lat, lng) => {
                        setLocForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
                        setPickingOnMap(false);
                        setLocModalOpen(true);
                        notify(`Picked coordinates (${lat}, ${lng}) from map.`, 'success');
                      }}
                    />
                    {boundaryPolygon.length >= 3 && (
                      <Polygon
                        positions={boundaryPolygon}
                        pathOptions={{
                          color: '#0ea5e9',
                          weight: 2.5,
                          dashArray: '6 6',
                          fillColor: '#0ea5e9',
                          fillOpacity: 0.04,
                        }}
                      />
                    )}
                    {pathways
                      .filter((pw) => pw.isVerified !== false)
                      .map((pw) => (
                        <Polyline
                          key={pw.id}
                          positions={pw.points}
                          pathOptions={{ color: '#cbd5e1', weight: 2, opacity: 0.65 }}
                        />
                      ))}
                    <Marker
                      position={[mainGateCoords.lat, mainGateCoords.lng]}
                      icon={makePinIcon(fromLocId === 'gate' ? '#f59e0b' : '#64748b', fromLocId === 'gate')}
                      draggable
                      eventHandlers={{
                        click: () => setFromLocId('gate'),
                        dragend: (e) => {
                          const latlng = e.target.getLatLng();
                          const next = { lat: Number(latlng.lat.toFixed(6)), lng: Number(latlng.lng.toFixed(6)) };
                          setMainGateCoords(next);
                          try {
                            localStorage.setItem(MAIN_GATE_STORAGE_KEY, JSON.stringify(next));
                          } catch {
                            // ignore storage errors
                          }
                          setFromLocId('gate');
                          notify(`Main Gate position updated (${next.lat}, ${next.lng})!`, 'success');
                        },
                      }}
                    >
                      <Popup>
                        <strong>IIIT RK Valley — Main Gate 1</strong><br />
                        ({mainGateCoords.lat.toFixed(5)}, {mainGateCoords.lng.toFixed(5)})<br />
                        <span style={{ fontSize: 11 }}>Drag pin to fine-tune Main Gate location</span>
                      </Popup>
                    </Marker>
                    {userCoords && (
                      <Marker
                        position={[userCoords.lat, userCoords.lng]}
                        icon={makePinIcon('#2563eb', true)}
                        eventHandlers={{
                          click: () => setFromLocId('my-location'),
                        }}
                      >
                        <Popup>
                          <strong>Your Current Location (GPS)</strong><br />
                          Accuracy: ±{userCoords.accuracy} m<br />
                          Status: {userCoords.insideCampus ? 'Inside Campus' : 'Outside Campus Boundary'}
                        </Popup>
                      </Marker>
                    )}
                    {locations.map((loc: any) => {
                      const isSel = selectedLoc?.id === loc.id;
                      const isStart = fromLocId === loc.id && !isSel;
                      const color = isSel ? '#dc2626' : getCategoryColor(loc.category);
                      return (
                        <Marker
                          key={loc.id}
                          position={[loc.latitude, loc.longitude]}
                          icon={makePinIcon(color, isSel || isStart)}
                          eventHandlers={{ click: () => setSelectedLocId(loc.id) }}
                        >
                          <Popup>
                            <strong>{loc.name}</strong><br />
                            {loc.building} ({loc.floor || 'Ground'})<br />
                            <span style={{ fontSize: 11 }}>{loc.description}</span>
                          </Popup>
                        </Marker>
                      );
                    })}
                    {activeRoute && !activeRoute.error && activeRoute.points.length > 1 && (
                      <Polyline
                        positions={activeRoute.points}
                        pathOptions={{ color: '#0ea5e9', weight: 4.5, dashArray: '8 8' }}
                      />
                    )}
                  </MapContainer>
                </div>
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
                  Restricted to the official <strong>IIIT RGUKT RK Valley</strong> campus boundary (OpenStreetMap <code>way/829050695</code>). Routes follow verified internal campus pedestrian pathways.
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
                        {selectedLoc.building} · {selectedLoc.floor || 'Ground'} · Landmark: {selectedLoc.landmarks || 'Campus Center'}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-700">{selectedLoc.description}</p>
                  {activeRoute?.error ? (
                    <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                      <strong>Internal Route Unavailable:</strong> {activeRoute.error}
                    </div>
                  ) : (
                    activeRoute && (
                      <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-950">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-sky-900">
                          <span className="inline-flex items-center gap-1.5">
                            <Navigation className="h-4 w-4 text-sky-700" />
                            Route: {fromPoint.label} → {selectedLoc.name}
                          </span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-sky-800 border border-sky-200">
                            {activeRoute.distanceMeters} m · ~{activeRoute.walkingMinutes} min walk
                          </span>
                        </div>
                        <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] text-sky-900">
                          {activeRoute.steps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    )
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

      <Modal
        open={locModalOpen}
        onClose={() => {
          setLocModalOpen(false);
          setEditingLocId(null);
        }}
        title={editingLocId ? 'Edit Campus Location' : 'Add Campus Location'}
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Name *</Label><Input value={locForm.name} onChange={(e) => setLocForm({ ...locForm, name: e.target.value })} /></div>
            <div>
              <Label>Category</Label>
              <Select value={locForm.category} onChange={(e) => setLocForm({ ...locForm, category: e.target.value })}>
                {CAMPUS_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </Select>
            </div>
            <div><Label>Building *</Label><Input value={locForm.building} onChange={(e) => setLocForm({ ...locForm, building: e.target.value })} /></div>
            <div><Label>Available Floors</Label><Input value={locForm.floor} onChange={(e) => setLocForm({ ...locForm, floor: e.target.value })} placeholder="e.g. Ground – 2nd Floor" /></div>
            <div><Label>Latitude *</Label><Input type="number" step="0.000001" value={locForm.latitude} onChange={(e) => setLocForm({ ...locForm, latitude: Number(e.target.value) })} /></div>
            <div><Label>Longitude *</Label><Input type="number" step="0.000001" value={locForm.longitude} onChange={(e) => setLocForm({ ...locForm, longitude: Number(e.target.value) })} /></div>
            <div><Label>Entrance Latitude (optional)</Label><Input type="number" step="0.000001" value={locForm.entranceLat} onChange={(e) => setLocForm({ ...locForm, entranceLat: e.target.value })} placeholder="Auto-snap if blank" /></div>
            <div><Label>Entrance Longitude (optional)</Label><Input type="number" step="0.000001" value={locForm.entranceLng} onChange={(e) => setLocForm({ ...locForm, entranceLng: e.target.value })} placeholder="Auto-snap if blank" /></div>
          </div>
          <div><Label>Landmarks</Label><Input value={locForm.landmarks} onChange={(e) => setLocForm({ ...locForm, landmarks: e.target.value })} /></div>
          <div><Label>Description *</Label><Textarea rows={2} value={locForm.description} onChange={(e) => setLocForm({ ...locForm, description: e.target.value })} /></div>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <span className="text-slate-600">Need to adjust the pin visually?</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setLocModalOpen(false);
                setPickingOnMap(true);
              }}
            >
              <MapPin className="h-3.5 w-3.5" /> Pick Position on Map
            </Button>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={locForm.isVerified}
              onChange={(e) => setLocForm({ ...locForm, isVerified: e.target.checked })}
            />
            Verified & approved internal campus location
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setLocModalOpen(false); setEditingLocId(null); }}>Cancel</Button>
            <Button onClick={() => saveLocMutation.mutate()} disabled={saveLocMutation.isPending}>
              {editingLocId ? 'Save Changes' : 'Add Location'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={pathwayModalOpen}
        onClose={() => {
          setPathwayModalOpen(false);
          setEditingPathwayId(null);
        }}
        title="Manage Internal Pedestrian Pathways"
      >
        <div className="space-y-4">
          <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">
            {pathways.map((pw) => (
              <div key={pw.id} className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs">
                <div>
                  <p className="font-semibold text-slate-800">{pw.name}</p>
                  <p className="text-[10px] text-slate-500">{pw.points.length} coordinate points</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPathwayId(pw.id);
                      setPathwayForm({
                        name: pw.name,
                        pointsText: pw.points.map(([la, ln]) => `${la}, ${ln}`).join('\n'),
                      });
                    }}
                    className="text-navy-700 hover:underline font-semibold"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePathwayMutation.mutate(pw.id)}
                    className="text-rose-600 hover:text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h4 className="text-xs font-bold text-slate-800">
              {editingPathwayId ? 'Edit Pathway' : 'Add New Pedestrian Pathway'}
            </h4>
            <div>
              <Label>Pathway Name *</Label>
              <Input
                value={pathwayForm.name}
                onChange={(e) => setPathwayForm({ ...pathwayForm, name: e.target.value })}
                placeholder="e.g. Library to CSE Walkway"
              />
            </div>
            <div>
              <Label>Coordinates (one "lat, lng" per line) *</Label>
              <Textarea
                rows={4}
                value={pathwayForm.pointsText}
                onChange={(e) => setPathwayForm({ ...pathwayForm, pointsText: e.target.value })}
                placeholder={"14.335694, 78.539745\n14.335774, 78.541062"}
              />
            </div>
            <div className="flex justify-end gap-2">
              {editingPathwayId && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditingPathwayId(null);
                    setPathwayForm({ name: '', pointsText: '' });
                  }}
                >
                  New Pathway
                </Button>
              )}
              <Button onClick={() => savePathwayMutation.mutate()} disabled={savePathwayMutation.isPending}>
                {editingPathwayId ? 'Update Pathway' : 'Add Pathway'}
              </Button>
            </div>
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
