import { useEffect, useState } from "react";

/** toast("Saved") from anywhere. */
export function toast(text: string, tone: "ok" | "error" = "ok") {
  window.dispatchEvent(new CustomEvent("cc:toast", { detail: { text, tone } }));
}

export function ToastHost() {
  const [items, setItems] = useState<{ id: number; text: string; tone: string }[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const { text, tone } = (e as CustomEvent).detail;
      const id = Date.now() + Math.random();
      setItems((x) => [...x.slice(-2), { id, text, tone }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000);
    };
    window.addEventListener("cc:toast", on);
    return () => window.removeEventListener("cc:toast", on);
  }, []);
  return (
    <div className="cc-toasts" role="status" aria-live="polite">
      {items.map((i) => <div key={i.id} className={`cc-toast cc-toast-${i.tone}`}>{i.text}</div>)}
    </div>
  );
}
