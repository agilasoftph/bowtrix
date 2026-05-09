import { Search } from 'lucide-react';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export default function SearchInput({ value, onChange, placeholder = 'Search...', className = '' }: SearchInputProps) {
  return (
    <div className={`relative ${className}`}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-stone-500 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 text-gray-900 dark:text-white rounded-xl pl-9 pr-4 py-2.5 text-sm placeholder:text-gray-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-orange-500 transition-colors"
      />
    </div>
  );
}
