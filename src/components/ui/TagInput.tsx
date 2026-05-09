interface TagInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  label: string;
}

import { useState } from 'react';

export default function TagInput({ tags, onChange, placeholder, label }: TagInputProps) {
  const [input, setInput] = useState('');

  function add() {
    const val = input.trim();
    if (val && !tags.includes(val)) {
      onChange([...tags, val]);
      setInput('');
    }
  }

  return (
    <div>
      <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">{label}</label>
      <div className="flex gap-2 mb-2">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder={placeholder}
          className="flex-1 bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors placeholder:text-gray-400 dark:placeholder:text-stone-500"
        />
        <button
          type="button"
          onClick={add}
          className="bg-orange-500/20 text-orange-600 dark:text-orange-400 hover:bg-orange-500/30 rounded-xl px-3 text-sm font-medium transition-colors"
        >
          Add
        </button>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map(tag => (
            <span key={tag} className="bg-gray-100 dark:bg-stone-800 text-gray-700 dark:text-stone-300 text-xs px-2.5 py-1.5 rounded-lg flex items-center gap-1">
              {tag}
              <button
                type="button"
                onClick={() => onChange(tags.filter(t => t !== tag))}
                className="text-gray-400 dark:text-stone-500 hover:text-red-500 dark:hover:text-red-400 ml-0.5 leading-none"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
