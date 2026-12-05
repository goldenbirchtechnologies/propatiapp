'use client';

import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

import 'leaflet/dist/leaflet.css';

export type Step3MapProps = {
  center: [number, number];
  zoom?: number;
  onPick: (lat: number, lng: number) => void;
};

function FixDefaultIcon() {
  useEffect(() => {
    const iconDefault = L.Marker.prototype.options.icon;
    if (iconDefault && (iconDefault as any)._retrieve) return;
    delete (L.Icon.Default.prototype as any)._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
      iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    });
  }, []);
  return null;
}

function MapClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function FlyTo({ center, zoom }: { center: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, zoom ?? map.getZoom(), { duration: 1.2 });
  }, [center, map, zoom]);
  return null;
}

/**
 * Leaflet touches `window` at import time, so it must never be evaluated during
 * SSR. Step3Location loads this module through next/dynamic with ssr: false.
 */
export default function Step3Map({ center, zoom = 13, onPick }: Step3MapProps) {
  return (
    <MapContainer center={center} zoom={zoom} className="h-full w-full" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FixDefaultIcon />
      <MapClickHandler onPick={onPick} />
      <FlyTo center={center} zoom={zoom} />
      <Marker
        position={center}
        draggable
        eventHandlers={{
          dragend: (e) => {
            const pos = e.target.getLatLng();
            onPick(pos.lat, pos.lng);
          },
        }}
      />
    </MapContainer>
  );
}
