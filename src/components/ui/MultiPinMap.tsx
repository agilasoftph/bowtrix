interface MapItem {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  description?: string;
}

interface MultiPinMapProps {
  items: MapItem[];
  className?: string;
}

export default function MultiPinMap({ items, className = '' }: MultiPinMapProps) {
  if (items.length === 0) return null;

  const lats = items.map(i => i.latitude);
  const lngs = items.map(i => i.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  // Add padding around the bounding box
  const padLat = Math.max((maxLat - minLat) * 0.3, 0.01);
  const padLng = Math.max((maxLng - minLng) * 0.3, 0.01);

  const bbox = `${minLng - padLng},${minLat - padLat},${maxLng + padLng},${maxLat + padLat}`;

  // Use first item as the main marker for single-item case
  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;

  const src = items.length === 1
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${minLng - padLng}%2C${minLat - padLat}%2C${maxLng + padLng}%2C${maxLat + padLat}&layer=mapnik&marker=${lats[0]}%2C${lngs[0]}`
    : `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik`;

  const link = `https://www.openstreetmap.org/#map=11/${centerLat}/${centerLng}`;

  return (
    <div className={`relative rounded-2xl overflow-hidden bg-stone-800 border border-stone-700 ${className}`}>
      <iframe
        title="Locations map"
        src={src}
        className="w-full h-full border-0"
        loading="lazy"
      />
      <div className="absolute bottom-3 right-3 flex gap-2">
        <span className="bg-stone-950/80 backdrop-blur-sm text-stone-300 text-xs px-2.5 py-1.5 rounded-lg">
          {items.length} location{items.length !== 1 ? 's' : ''}
        </span>
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-stone-950/80 backdrop-blur-sm text-orange-400 text-xs px-2.5 py-1.5 rounded-lg hover:bg-stone-950 transition-colors"
        >
          Open in Maps
        </a>
      </div>
    </div>
  );
}
