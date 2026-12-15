import { useCallback, useEffect, useState } from 'react';
import { Activity, Bike, MapPin, RefreshCw, Save, ShoppingBag, Store as StoreIcon } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useApp } from '../context/AppContext';
import { ActivityLogItem, City, GridCell, Order, User } from '../types';
import { GridActivityMap, GridMapRider, GridMapStore } from './GridActivityMap';

interface GridOverviewResponse {
  city: City | null;
  gridCells: GridCell[];
  assignedGridIds: string[];
  stores: GridMapStore[];
  riders: GridMapRider[];
  activeOrders: Order[];
  activities: ActivityLogItem[];
}

interface Props {
  isSuperAdmin?: boolean;
  managers?: User[];
}

export function LiveGridDashboard({ isSuperAdmin = false, managers = [] }: Props) {
  const { cities, selectedCity, socket, showToast } = useApp();
  const [cityId, setCityId] = useState<string>(selectedCity?._id || '');
  const [data, setData] = useState<GridOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedManagerId, setSelectedManagerId] = useState<string>('');
  const [draftGridIds, setDraftGridIds] = useState<string[]>([]);
  const [savingGrids, setSavingGrids] = useState(false);

  useEffect(() => {
    if (!cityId && selectedCity?._id) setCityId(selectedCity._id);
  }, [cityId, selectedCity]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const qs = cityId ? `?cityId=${encodeURIComponent(cityId)}` : '';
      const res = await apiFetch<GridOverviewResponse>(`/admin/grid-overview${qs}`);
      setData(res);
    } catch (err) {
      showToast((err as Error).message || 'Failed to load 6km² grid overview');
    } finally {
      setLoading(false);
    }
  }, [cityId, showToast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!selectedManagerId) {
      setDraftGridIds([]);
      return;
    }
    const mgr = managers.find((m) => m._id === selectedManagerId);
    setDraftGridIds(mgr?.assignedGridIds || []);
  }, [selectedManagerId, managers]);

  useEffect(() => {
    if (!socket) return;
    const onActivity = (act: ActivityLogItem) => {
      setData((prev) =>
        prev
          ? {
              ...prev,
              activities: [act, ...prev.activities].slice(0, 60),
            }
          : prev
      );
    };
    const onRiderLoc = (loc: { riderId: string; lat: number; lng: number; gridId: string }) => {
      setData((prev) =>
        prev
          ? {
              ...prev,
              riders: prev.riders.map((r) =>
                r._id === loc.riderId
                  ? { ...r, lat: loc.lat, lng: loc.lng, gridId: loc.gridId, hasLiveCoords: true, isOnline: true }
                  : r
              ),
            }
          : prev
      );
    };
    const onOrderChange = () => {
      loadOverview();
    };

    socket.on('activity:new', onActivity);
    socket.on('rider:location', onRiderLoc);
    socket.on('order:created', onOrderChange);
    socket.on('order:updated', onOrderChange);
    socket.on('rider:assigned', onOrderChange);

    return () => {
      socket.off('activity:new', onActivity);
      socket.off('rider:location', onRiderLoc);
      socket.off('order:created', onOrderChange);
      socket.off('order:updated', onOrderChange);
      socket.off('rider:assigned', onOrderChange);
    };
  }, [socket, loadOverview]);

  const handleToggleGrid = useCallback(
    (gridId: string) => {
      if (!isSuperAdmin || !selectedManagerId) return;
      setDraftGridIds((prev) =>
        prev.includes(gridId) ? prev.filter((id) => id !== gridId) : [...prev, gridId]
      );
    },
    [isSuperAdmin, selectedManagerId]
  );

  const handleSaveManagerGrids = async () => {
    if (!selectedManagerId) return;
    setSavingGrids(true);
    try {
      await apiFetch(`/admin/managers/${selectedManagerId}/grids`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignedGridIds: draftGridIds,
          cityId: cityId || undefined,
        }),
      });
      showToast(`Assigned ${draftGridIds.length} 6km² zone(s) to Admin`);
    } catch (err) {
      showToast((err as Error).message || 'Failed to assign zones');
    } finally {
      setSavingGrids(false);
    }
  };

  const centerLat = data?.city?.center?.lat ?? 29.0;
  const centerLng = data?.city?.center?.lng ?? 79.0;
  const highlightedGrids = isSuperAdmin && selectedManagerId ? draftGridIds : data?.assignedGridIds || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200/80 dark:border-[#D4AF37]/25 bg-white dark:bg-[#141418] p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-extrabold text-navy dark:text-amber-50 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#FF5A00] dark:text-[#F5C451]" />
            6km × 6km Square Zone Map & Live Activity
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Real-time view of customers, riders, and store owners across 6km² square zones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && cities.length > 0 && (
            <select
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-navy dark:text-amber-50"
            >
              {cities.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}, {c.state}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 dark:border-[#D4AF37]/30 px-3 py-1.5 text-xs font-bold text-[#FF5A00] dark:text-[#F5C451] hover:bg-orange-50 dark:hover:bg-zinc-900 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {isSuperAdmin && managers.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-[#D4AF37]/30 bg-amber-50/60 dark:bg-[#1A1712] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-amber-900 dark:text-[#F5C451]">
              Assign 6km² Squares to Location Admin:
            </span>
            <select
              value={selectedManagerId}
              onChange={(e) => setSelectedManagerId(e.target.value)}
              className="rounded-xl border border-amber-300 dark:border-[#D4AF37]/40 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-navy dark:text-amber-50"
            >
              <option value="">-- Select Location Admin --</option>
              {managers.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.name} ({m.phone})
                </option>
              ))}
            </select>
            {selectedManagerId && (
              <span className="text-xs text-slate-600 dark:text-zinc-300">
                Click squares on the map below ({draftGridIds.length} selected)
              </span>
            )}
          </div>
          {selectedManagerId && (
            <button
              type="button"
              onClick={handleSaveManagerGrids}
              disabled={savingGrids}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5A00] text-white px-3.5 py-1.5 text-xs font-bold shadow hover:bg-orange-600 transition"
            >
              <Save className="w-3.5 h-3.5" />
              {savingGrids ? 'Saving...' : 'Save Assigned Zones'}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141418] p-4 shadow-sm">
          <GridActivityMap
            centerLat={centerLat}
            centerLng={centerLng}
            gridCells={data?.gridCells || []}
            assignedGridIds={highlightedGrids}
            stores={data?.stores || []}
            riders={data?.riders || []}
            activeOrders={data?.activeOrders || []}
            selectableGrids={isSuperAdmin && Boolean(selectedManagerId)}
            onToggleGrid={handleToggleGrid}
          />
          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-orange-50 dark:bg-zinc-900 p-2.5">
              <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                <StoreIcon className="w-3.5 h-3.5 text-orange-500" /> Stores
              </p>
              <p className="text-lg font-extrabold text-navy dark:text-amber-50">
                {data?.stores.length ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 dark:bg-zinc-900 p-2.5">
              <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                <Bike className="w-3.5 h-3.5 text-emerald-500" /> Online Riders
              </p>
              <p className="text-lg font-extrabold text-navy dark:text-amber-50">
                {(data?.riders || []).filter((r) => r.isOnline).length} / {data?.riders.length ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-sky-50 dark:bg-zinc-900 p-2.5">
              <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                <ShoppingBag className="w-3.5 h-3.5 text-sky-500" /> Active Orders
              </p>
              <p className="text-lg font-extrabold text-navy dark:text-amber-50">
                {data?.activeOrders.length ?? 0}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141418] p-4 shadow-sm flex flex-col max-h-[540px]">
          <h3 className="text-sm font-extrabold text-navy dark:text-amber-50 flex items-center gap-1.5 mb-3">
            <Activity className="w-4 h-4 text-[#FF5A00]" />
            Live Customer, Rider & Store Activity
          </h3>
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {(data?.activities || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                No activity recorded yet in these 6km² zones.
              </p>
            ) : (
              data!.activities.map((act) => (
                <div
                  key={act._id}
                  className="rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/70 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-bold uppercase tracking-wide text-[10px] px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 dark:bg-amber-950/60 dark:text-amber-300">
                      {act.actorRole.replace('_', ' ')}
                    </span>
                    {act.gridId && (
                      <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                        {act.gridId}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-700 dark:text-zinc-200 font-medium">{act.message}</p>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {new Date(act.createdAt).toLocaleTimeString('en-IN')}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
