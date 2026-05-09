export default function LoadingSpinner() {
  return (
    <div className="flex justify-center py-12">
      <div className="w-8 h-8 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
    </div>
  );
}
