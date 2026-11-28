export default function Loading() {
  return (
    <div className="min-h-screen bg-[var(--admin-bg,#F8FAFC)] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="animate-spin w-8 h-8 border-2 border-[var(--admin-primary,#003CBE)] border-t-transparent rounded-full" />
        <p className="text-[15px] text-[var(--admin-muted-color,#64748B)]">Loading...</p>
      </div>
    </div>
  );
}
