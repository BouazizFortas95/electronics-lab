import { createPortal } from 'react-dom';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { useGame } from '../store/game';
import { dicts } from '../i18n';

export const useT = () => dicts[useGame((s) => s.lang)];
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const PATHS = {
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', more: 'M12 5.5v.01M12 12v.01M12 18.5v.01', sound: 'M4 9v6h4l5 4V5L8 9H4M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12', mute: 'M4 9v6h4l5 4V5L8 9H4M17 9l5 6M22 9l-5 6', check: 'M5 12.5l4.500 4.500L19 7.500', arrow: 'M5 12h14M13 6l6 6-6 6', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', grid: 'M4 4h16v16H4zM4 9.500h16M4 15h16M9.500 4v16M15 4v16', warn: 'M12 4l9.500 16h-19zM12 10v4.500M12 17.300v.01',
  play: 'M8 5.500v13l10.500-6.500z', stop: 'M7 7h10v10H7z', undo: 'M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-3', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', flow: 'M3 12h.01M9 12h.01M15 12h.01M18 8l4 4-4 4',
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v5.500M12 7.600v.01',
  meter: 'M4 4h16v16H4zM7.500 14a4.500 4.500 0 0 1 9 0M12 14l2.500-3.500M8 17h.01M16 17h.01', board: 'M4 6h16v12H4zM8 10h5v4H8zM16 10v4', bread: 'M4 6h16v12H4zM8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01', all: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  // Parts, drawn as the symbols of a circuit diagram
  led: 'M2 13h5M7 8v10l9-5zM16 8v10M16 13h6M13.500 5.500L16 3M17.500 6.500L20 4', res: 'M1.500 12h3l1.500-4.500 3 9 3-9 3 9 3-9 1.500 4.500h3', btn: 'M2 15h5M17 15h5M7 15h.01M17 15h.01M6 10h12M12 10V5', knob: 'M1.500 16h3l1.500-3 3 6 3-6 3 6 3-6 1.500 3h3M12 3v7M9.500 7.500L12 10l2.500-2.500',
  ldr: 'M13 5.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15M7.500 13h1.500l1.500-3 2.500 6 2.500-6 1.500 3h1.500M2 3l4 4M6 4v3H3', temp: 'M10 13.500V5.500a2 2 0 1 1 4 0v8a4 4 0 1 1-4 0zM12 9.500v7', buzzer: 'M4 8h16a8 8 0 0 1-16 0zM9 15.500V21M15 15.500V21', servo: 'M4 11h13v9H4zM7 11a3.500 3.500 0 0 1 7 0M11 10l9-6',
  npn: 'M2 12h7M9 6v12M9 10l8-4.500V2M9 14l8 4.500V22M17 18.500l-4-.3M17 18.500l-2-3.300', diode: 'M2 12h6M8 7v10l8-5zM16 7v10M16 12h6', motor: 'M12 4.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15M9 15V9l3 4 3-4v6M12 4.500V2M12 19.500V22',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ n, className = 'size-5' }: { n: IconName; className?: string }) => <svg viewBox="0 0 24 24" className={`shrink-0 ${className} ${n === 'back' || n === 'arrow' || n === 'undo' ? 'rtl:-scale-x-100' : ''}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[n]} /></svg>;
export function Stars({ n, big = false }: { n: number; big?: boolean }) {
  const T = useT();
  return <span role="img" aria-label={T.ui.stars.replace('{n}', String(n))} className="inline-flex gap-0.5">{[1, 2, 3].map((i) => <svg key={i} viewBox="0 0 24 24" className={big ? 'size-10' : 'size-4.5'} fill={i <= n ? '#e3b341' : '#dfe7e3'} stroke={i <= n ? '#a87c14' : '#b9c7c0'} strokeWidth={1.2} aria-hidden><path d="M12 3l2.700 5.800 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z" /></svg>)}</span>;
}
/** A translated sentence with controls in its holes. Each language keeps its own word order. */
export const Rich = ({ text, with: w }: { text: string; with: Record<string, ReactNode> }) => <>{text.split(/(\{\w+\})/).map((x, i) => <Fragment key={i}>{x[0] === '{' ? w[x.slice(1, -1)] : x}</Fragment>)}</>;
export const LangSwitch = ({ mask = false }: { mask?: boolean }) => { const { lang, set } = useGame(); return <button className={mask ? 'btn-mask' : 'btn'} lang={lang === 'en' ? 'ar' : 'en'} onClick={() => set({ lang: lang === 'en' ? 'ar' : 'en' })}>{lang === 'en' ? 'العربية' : 'English'}</button>; };
export const SoundSwitch = () => { const { sound, set } = useGame(), T = useT(); return <button className="icon-btn" aria-label={sound ? T.ui.mute : T.ui.sound} onClick={() => set({ sound: !sound })}><Icon n={sound ? 'sound' : 'mute'} /></button>; };

/** Focus for a panel that replaced the button that opened it. Leaves the focus alone if it is still somewhere. */
export function useLanding<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => { if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true }); }, []);
  return ref;
}

/** Dialog that takes focus, keeps it inside, closes on Escape and gives focus back. */
export function Modal({ title, onClose, children, wide = false }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  const T = useT(), ref = useRef<HTMLDivElement>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null; ref.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && close.current) { e.stopPropagation(); close.current(); }
      if (e.key !== 'Tab') return;
      const f = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,summary,a[href]')], a = document.activeElement;
      if (!f.length) { e.preventDefault(); return; }
      if (e.shiftKey ? a === f[0] || a === ref.current : a === f[f.length - 1]) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('keydown', k, true); before?.focus?.(); };
  }, []);
  // Drawn in the page body, so a dialog opened from a green bar does not take over its light text.
  return createPortal(<div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/55 p-3">
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`rise max-h-[calc(100dvh-1.5rem)] w-full overflow-y-auto rounded-lg bg-card p-5 shadow-2xl outline-none sm:p-6 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
      <div className="mb-3 flex items-start justify-between gap-4"><h2 className="text-2xl">{title}</h2>{onClose && <button className="icon-btn -me-2 -mt-1" onClick={onClose} aria-label={T.ui.close}><Icon n="close" /></button>}</div>
      {children}
    </div>
  </div>, document.body);
}
