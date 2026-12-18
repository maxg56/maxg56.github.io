'use client';
import { useEffect, useRef } from 'react';

// Fenêtre modale : place le focus à l'intérieur, l'y garde, et le rend en fermant.
export default function Modal({ label, className, frameClass = 'frame', onClose, children }: {
  label: string; className: string; frameClass?: string; onClose?: () => void; children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>('[data-first],[data-close]');
    first?.focus({ preventScroll: true });
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input')]
        .filter(x => x.offsetParent && x.tabIndex >= 0);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => {
      document.removeEventListener('keydown', trap);
      if (back?.isConnected && back.offsetParent) back.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className={className} role="dialog" aria-modal="true" aria-label={label}
      onPointerDown={e => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={frameClass} ref={box}>{children}</div>
    </div>
  );
}
