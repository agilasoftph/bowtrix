import { CheckCircle } from 'lucide-react';

export default function VerifiedBadge({ className = '' }: { className?: string }) {
  return (
    <span title="Verified"><CheckCircle className={`w-4 h-4 text-orange-400 flex-shrink-0 ${className}`} /></span>
  );
}
