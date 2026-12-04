"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "info";

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  duration?: number;
}

interface ToastContextValue {
  toasts: readonly ToastItem[];
  toast: (item: Omit<ToastItem, "id">) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Minimal, dependency-free toast/notifications provider.
 *
 * Used by the embedded staking widget (mounted inside
 * `EmbedStakingClient` so the widget stays self-contained for iframe
 * embedding). Success notifications are shown only after a transaction
 * has been confirmed on-chain; failures are reported through the
 * existing error-state paths instead.
 */
export function ToastProvider({
  children,
}: {
  children?: React.ReactNode;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const toast = useCallback(
    (item: Omit<ToastItem, "id">): string => {
      const id = String(nextId.current++);
      const entry: ToastItem = { id, duration: 4000, ...item };
      setToasts((current) => [...current, entry]);
      if (entry.duration && entry.duration > 0) {
        window.setTimeout(() => {
          setToasts((current) => current.filter((t) => t.id !== id));
        }, entry.duration);
      }
      return id;
    },
    [],
  );

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({ toasts, toast, dismiss }),
    [toasts, toast, dismiss],
  );

  const variantStyle: Record<ToastVariant, string> = {
    success:
      "border border-emerald-500/50 bg-emerald-500/10 text-emerald-100",
    error: "border border-destructive/50 bg-destructive/10 text-destructive",
    info: "border border-primary/50 bg-primary/10 text-primary",
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        className="fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-none"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            className={cn(
              "pointer-events-auto flex w-full items-start gap-3 rounded-lg border p-4 text-sm font-medium shadow-lg backdrop-blur animate-in fade-in slide-in-from-right-2 duration-200",
              variantStyle[item.variant],
            )}
          >
            {item.variant === "success" && (
              <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            <div className="min-w-0">
              {item.title && (
                <div className="font-semibold">{item.title}</div>
              )}
              {item.description && (
                <div className="text-[12px] leading-none opacity-90">
                  {item.description}
                </div>
              )}
            </div>
            <button
              onClick={() => dismiss(item.id)}
              className="ml-auto shrink-0 opacity-60 hover:opacity-100"
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

// Re-export the provider under the familiar `Toast` name so a single
// `<Toast />` element both provides the context and renders notifications.
export const Toast = ToastProvider;
