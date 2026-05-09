import { Target, Crosshair, Users, Shield, MapPin, Award, CircleDot, Crown } from 'lucide-react';
import type { Badge as BadgeType } from '../../lib/database.types';

const iconMap: Record<string, React.ElementType> = {
  'target': Target,
  'crosshair': Crosshair,
  'users': Users,
  'shield': Shield,
  'map-pin': MapPin,
  'award': Award,
  'circle-dot': CircleDot,
  'crown': Crown,
};

interface BadgeProps {
  badge: BadgeType;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

export default function BadgeIcon({ badge, size = 'md', showLabel = false }: BadgeProps) {
  const Icon = iconMap[badge.icon] || Target;
  const sizes = { sm: 'w-8 h-8', md: 'w-10 h-10', lg: 'w-12 h-12' };
  const iconSizes = { sm: 'w-4 h-4', md: 'w-5 h-5', lg: 'w-6 h-6' };

  return (
    <div className={`flex flex-col items-center gap-1.5 ${showLabel ? '' : ''}`}>
      <div
        className={`${sizes[size]} rounded-full flex items-center justify-center ring-2`}
        style={{ backgroundColor: `${badge.color}20`, boxShadow: `0 0 0 2px ${badge.color}40` }}
        title={badge.name}
      >
        <Icon className={iconSizes[size]} style={{ color: badge.color }} />
      </div>
      {showLabel && (
        <div className="text-center">
          <div className="text-gray-800 dark:text-stone-200 text-xs font-medium">{badge.name}</div>
          <div className="text-gray-500 dark:text-stone-500 text-xs">{badge.description}</div>
        </div>
      )}
    </div>
  );
}
