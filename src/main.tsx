import '@fontsource-variable/rubik';
import './index.css';
import { Component, lazy, StrictMode, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useGame } from './store/game';
import { setSound } from './audio/audio';
import { useT } from './ui/common';
import { Home, List } from './ui/Menus';

// The printing on the boards is drawn with this font, so the 3D code waits for it.
const font = document.fonts.load('600 24px "Rubik Variable"').catch(() => undefined);
const Game = lazy(() => font.then(() => import('./ui/Game')));
const Tiers = lazy(() => import('./ui/Tiers'));
const Academy = lazy(() => import('./ui/Academy'));
const hasWebGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

function Loading() { const T = useT(); return <div role="status" className="grid min-h-dvh place-content-center justify-items-center gap-4 text-mute"><span className="size-8 animate-spin rounded-full border-4 border-line border-t-mask" />{T.ui.loading}</div>; }
function Crash({ text }: { text: string }) { const T = useT(); return <div role="alert" className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center"><p className="max-w-md text-lg">{text}</p><button className="btn-main" onClick={() => location.reload()}>{T.ui.reload}</button></div>; }
class Guard extends Component<{ children: ReactNode; fallback: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() { return this.state.bad ? this.props.fallback : this.props.children; }
}
function App() {
  const { screen, lang, sound } = useGame(), T = useT(), [gl] = useState(hasWebGL);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = T.ui.title; }, [lang, T]);
  useEffect(() => setSound(sound), [sound]);
  // Screens share one page, so without this a new one would open as far down as the last one was scrolled.
  useLayoutEffect(() => { scrollTo(0, 0); }, [screen]);
  if (!gl) return <Crash text={T.ui.webgl} />;
  return <Guard fallback={<Crash text={T.ui.crash} />}><Suspense fallback={<Loading />}>{screen === 'home' && <Home />}{screen === 'list' && <List />}{screen === 'game' && <Game />}{screen === 'academy' && <Academy />}{screen === 'tiers' && <Tiers />}</Suspense></Guard>;
}
// Hot reload runs this file again, so the root is kept on the element.
const el = document.getElementById('root') as HTMLElement & { root?: Root };
(el.root ??= createRoot(el)).render(<StrictMode><App /></StrictMode>);
