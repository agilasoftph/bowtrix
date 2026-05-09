interface BowIconProps {
  className?: string;
}

export default function BowIcon({ className = 'w-5 h-5' }: BowIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Bow limb arc */}
      <path d="M 7 3 Q 2 12 7 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"/>
      {/* Bowstring */}
      <line x1="7" y1="3" x2="7" y2="21" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.7"/>
      {/* Arrow shaft */}
      <line x1="7" y1="12" x2="21" y2="12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      {/* Arrowhead */}
      <polygon points="21,12 17.5,10 17.5,14" fill="currentColor"/>
      {/* Fletching */}
      <line x1="7" y1="12" x2="9.5" y2="9.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.8"/>
      <line x1="7" y1="12" x2="9.5" y2="14.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.8"/>
    </svg>
  );
}
