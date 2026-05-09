import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
}

export default function EmptyState({ icon: Icon, title, description }: EmptyStateProps) {
  return (
    <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-12 text-center">
      <Icon className="w-12 h-12 text-gray-300 dark:text-stone-600 mx-auto mb-3" />
      <p className="text-gray-700 dark:text-stone-300 font-medium">{title}</p>
      {description && <p className="text-gray-500 dark:text-stone-500 text-sm mt-1">{description}</p>}
    </div>
  );
}
