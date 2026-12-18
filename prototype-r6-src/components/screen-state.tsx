import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
  onAction,
  icon,
}: {
  title: string;
  description: string;
  action: string;
  onAction: () => void;
  icon: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
      <div className="state-illu">{icon}</div>
      <h2 className="mt-4 text-lg font-bold">{title}</h2>
      <p className="mt-2 max-w-[260px] text-sm leading-relaxed text-muted-foreground">{description}</p>
      <button type="button" className="btn-yellow mt-4" onClick={onAction}>
        {action}
      </button>
    </div>
  );
}

export function ErrorState({
  title,
  description,
  onRetry,
}: {
  title: string;
  description: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center" role="alert">
      <div className="state-illu danger">
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      </div>
      <h2 className="mt-4 text-lg font-bold">{title}</h2>
      <p className="mt-2 max-w-[260px] text-sm leading-relaxed text-muted-foreground">{description}</p>
      <button type="button" className="btn-yellow mt-4" onClick={onRetry}>
        Coba lagi
      </button>
    </div>
  );
}
