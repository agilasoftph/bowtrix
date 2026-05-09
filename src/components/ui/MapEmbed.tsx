interface MapEmbedProps {
  latitude: number;
  longitude: number;
  name: string;
  zoom?: number;
  className?: string;
}

export default function MapEmbed({ latitude, longitude, name, zoom = 15, className = '' }: MapEmbedProps) {
  const bbox = 0.005 * (16 - zoom);
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${longitude - bbox}%2C${latitude - bbox}%2C${longitude + bbox}%2C${latitude + bbox}&layer=mapnik&marker=${latitude}%2C${longitude}`;
  const link = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=${zoom}/${latitude}/${longitude}`;

  return (
    <div className={`relative rounded-xl overflow-hidden bg-stone-800 ${className}`}>
      <iframe
        title={`Map: ${name}`}
        src={src}
        className="w-full h-full border-0"
        loading="lazy"
      />
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-2 right-2 bg-stone-950/80 backdrop-blur-sm text-orange-400 text-xs px-2 py-1 rounded-lg hover:bg-stone-950 transition-colors"
      >
        Open in Maps
      </a>
    </div>
  );
}
