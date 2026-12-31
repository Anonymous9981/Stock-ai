interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;
  return (
    <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[60] pointer-events-none px-4 max-w-[92vw]">
      <div className="glass-drop-strong rounded-2xl px-4 py-2.5 text-xs font-medium text-[var(--ink-primary)] whitespace-nowrap truncate shadow-lg">
        {message}
      </div>
    </div>
  );
}
