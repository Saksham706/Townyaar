import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { GridCell, Order } from '../types';

export interface GridMapStore {
  _id: string;
  name: string;
  lat: number;
  lng: number;
  gridId: string;
  isOpen: boolean;
}

export interface GridMapRider {
  _id: string;
  name: string;
  phone: string;
  isOnline: boolean;
  vehicleType: string;
  lat: number;
  lng: number;
  hasLiveCoords: boolean;
  gridId: string;
}

interface Props {
  centerLat: number;
  centerLng: number;
  gridCells: GridCell[];
  assignedGridIds?: string[];
  stores: GridMapStore[];
  riders: GridMapRider[];
  activeOrders: Order[];
  selectableGrids?: boolean;
  onToggleGrid?: (gridId: string) => void;
  height?: string;
}

export function GridActivityMap({
  centerLat,
  centerLng,
  gridCells,
  assignedGridIds = [],
  stores,
  riders,
  activeOrders,
  selectableGrids = false,
  onToggleGrid,
  height = '420px',
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView([centerLat, centerLng], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setView([centerLat, centerLng], 11);
    }
  }, [centerLat, centerLng]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Render 6km x 6km square grid cells
    gridCells.forEach((cell) => {
      const isAssigned = assignedGridIds.includes(cell.gridId);
      const rect = L.rectangle(
        [
          [cell.bounds.minLat, cell.bounds.minLng],
          [cell.bounds.maxLat, cell.bounds.maxLng],
        ],
        {
          color: isAssigned ? '#FF5A00' : '#64748B',
          weight: isAssigned ? 2.5 : 1,
          dashArray: isAssigned ? undefined : '4 4',
          fillColor: isAssigned ? '#FF5A00' : '#94A3B8',
          fillOpacity: isAssigned ? 0.16 : 0.05,
        }
      );

      rect.bindTooltip(
        `<div style="font-size:11px"><strong>6km² Zone: ${cell.gridId}</strong><br/>${
          isAssigned ? 'Assigned Zone' : selectableGrids ? 'Click to assign/unassign' : 'City Grid'
        }</div>`,
        { sticky: true }
      );

      if (selectableGrids && onToggleGrid) {
        rect.on('click', () => onToggleGrid(cell.gridId));
      }

      rect.addTo(group);
    });

    // 2. Render Stores
    stores.forEach((s) => {
      L.circleMarker([s.lat, s.lng], {
        radius: 8,
        color: '#9A3412',
        weight: 2,
        fillColor: s.isOpen ? '#F97316' : '#94A3B8',
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<strong>Store: ${s.name}</strong><br/>Status: ${s.isOpen ? 'Open' : 'Closed'}<br/>6km² Zone: ${s.gridId}`
        )
        .addTo(group);
    });

    // 3. Render Riders
    riders.forEach((r) => {
      L.circleMarker([r.lat, r.lng], {
        radius: 7,
        color: '#064E3B',
        weight: 2,
        fillColor: r.isOnline ? '#10B981' : '#6B7280',
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<strong>Rider: ${r.name}</strong> (${r.vehicleType})<br/>${
            r.isOnline ? 'ONLINE' : 'OFFLINE'
          }${r.hasLiveCoords ? ' · Live GPS' : ' · City Center'}<br/>6km² Zone: ${r.gridId}`
        )
        .addTo(group);
    });

    // 4. Render Active Customer Delivery Pins & Shortest Route Lines
    activeOrders.forEach((o) => {
      const cLat = o.deliveryAddress?.lat;
      const cLng = o.deliveryAddress?.lng;
      if (typeof cLat === 'number' && typeof cLng === 'number') {
        const custName = typeof o.customerId === 'object' ? o.customerId.name : 'Customer';
        L.circleMarker([cLat, cLng], {
          radius: 6,
          color: '#0369A1',
          weight: 2,
          fillColor: '#38BDF8',
          fillOpacity: 0.9,
        })
          .bindPopup(
            `<strong>Customer: ${custName}</strong><br/>Order: ${o.orderNumber} (${o.status})<br/>Dist: ${o.deliveryAddress.distanceKm} km`
          )
          .addTo(group);

        const storeObj = typeof o.storeId === 'object' ? o.storeId : null;
        const sCoords = storeObj?.location?.coordinates;
        if (Array.isArray(sCoords) && sCoords.length === 2) {
          const [sLng, sLat] = sCoords;
          L.polyline(
            [
              [sLat, sLng],
              [cLat, cLng],
            ],
            { color: '#0284C7', weight: 2, dashArray: '5 5', opacity: 0.75 }
          ).addTo(group);

          const riderObj = typeof o.deliveryPartnerId === 'object' ? o.deliveryPartnerId : null;
          const rCoords = riderObj?.riderProfile?.location?.coordinates;
          if (Array.isArray(rCoords) && rCoords.length === 2) {
            L.polyline(
              [
                [rCoords[1], rCoords[0]],
                [sLat, sLng],
              ],
              { color: '#10B981', weight: 2.5, opacity: 0.85 }
            ).addTo(group);
          }
        }
      }
    });
  }, [gridCells, assignedGridIds, stores, riders, activeOrders, selectableGrids, onToggleGrid]);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        style={{ height }}
        className="w-full rounded-2xl border border-slate-200 dark:border-zinc-800 overflow-hidden shadow-sm"
      />
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-zinc-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-orange-500 border border-orange-900 inline-block" />
          Store
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-emerald-500 border border-emerald-900 inline-block" />
          Online Rider
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-sky-400 border border-sky-800 inline-block" />
          Customer Order
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-orange-500/20 border-2 border-orange-500 inline-block" />
          6km × 6km Assigned Square
        </span>
      </div>
    </div>
  );
}
