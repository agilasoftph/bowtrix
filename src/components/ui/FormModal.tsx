interface FormModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  loading: boolean;
  error?: string;
  submitLabel?: string;
  children: React.ReactNode;
}

export default function FormModal({
  title,
  subtitle,
  onClose,
  onSubmit,
  loading,
  error,
  submitLabel = 'Save',
  children,
}: FormModalProps) {
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-700 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200 dark:border-stone-800">
          <h2 className="text-gray-900 dark:text-white text-lg font-bold">{title}</h2>
          {subtitle && <p className="text-gray-500 dark:text-stone-400 text-sm mt-1">{subtitle}</p>}
        </div>
        <form onSubmit={onSubmit} className="p-6 space-y-4">
          {children}
          {error && (
            <div className="text-red-500 dark:text-red-400 text-sm bg-red-50 dark:bg-red-500/10 rounded-xl px-4 py-2.5">{error}</div>
          )}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-100 dark:bg-stone-800 hover:bg-gray-200 dark:hover:bg-stone-700 text-gray-900 dark:text-white rounded-xl py-2.5 text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-white rounded-xl py-2.5 text-sm font-semibold transition-colors"
            >
              {loading ? 'Saving...' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
