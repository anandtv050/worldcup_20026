import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";

type ToastItem = {
  id: number;
  message: string;
  kind: "success" | "error" | "info";
};

type ToastCtx = (msg: string, kind?: ToastItem["kind"]) => void;
const Ctx = createContext<ToastCtx>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback<ToastCtx>((message, kind = "info") => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, message, kind }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3500);
  }, []);

  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {items.map((t) => (
          <div
            key={t.id}
            className={`rounded-lg px-4 py-3 shadow-lg text-sm font-medium animate-in slide-in-from-right ${
              t.kind === "success"
                ? "bg-green-700 text-white"
                : t.kind === "error"
                ? "bg-red-700 text-white"
                : "bg-wc-gold text-wc-ink"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  return useContext(Ctx);
}

export function useLevelUpDetector(currentLevel: number | undefined) {
  const toast = useToast();
  const [prevLevel, setPrevLevel] = useState<number | undefined>(currentLevel);
  useEffect(() => {
    if (currentLevel === undefined) return;
    if (prevLevel !== undefined && currentLevel > prevLevel) {
      toast(`Level up! You're now L${currentLevel}`, "success");
    }
    setPrevLevel(currentLevel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLevel]);
}
