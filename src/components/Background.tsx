import { useEffect, useMemo, useRef } from 'react';
import blackhole1080 from '../assets/blackhole-1080.webp';
import blackhole1920 from '../assets/blackhole-1920.webp';
import earth1080 from '../assets/earth-1080.webp';
import earth1920 from '../assets/earth-1920.webp';
import galaxy1080 from '../assets/galaxy-1080.webp';
import galaxy1920 from '../assets/galaxy-1920.webp';
import monolith1080 from '../assets/monolith-1080.webp';
import monolith1920 from '../assets/monolith-1920.webp';
import sunset1080 from '../assets/sunset-1080.webp';
import sunset1920 from '../assets/sunset-1920.webp';
import { THEMES } from '../lib/themes';

export const PHOTOS: Record<string, [string, string]> = { sunset: [sunset1080, sunset1920], galaxy: [galaxy1080, galaxy1920], blackhole: [blackhole1080, blackhole1920], monolith: [monolith1080, monolith1920], earth: [earth1080, earth1920] };

/**
 * Living background: optional photo with a slow drift and pointer parallax, glowing colour blobs,
 * a rotating aurora and floating light particles. Pure CSS animation (GPU transforms only);
 * everything stops under reduced motion.
 */
export function Background({ theme, reduce }: { theme: string; reduce: boolean }) {
  const photo = THEMES[theme]?.photo;
  const src = photo ? PHOTOS[photo][typeof innerWidth !== 'undefined' && innerWidth < 900 ? 0 : 1] : '';
  const lite = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4;
  const par = useRef<HTMLDivElement>(null);
  const motes = useMemo(() => Array.from({ length: lite ? 0 : 14 }, (_, i) => ({
    left: (i * 37) % 100, size: 2 + ((i * 7) % 5), dur: 14 + ((i * 11) % 18), delay: -((i * 13) % 30), drift: ((i % 5) - 2) * 18
  })), []);
  useEffect(() => {
    if (reduce || !matchMedia('(pointer:fine)').matches) return;
    // parallax moves ONE compositor layer directly: no style recalculation for the rest of the page
    let raf = 0, x = 0, y = 0;
    const onMove = (e: PointerEvent) => { x = e.clientX / innerWidth - 0.5; y = e.clientY / innerHeight - 0.5; if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (par.current) par.current.style.transform = `translate3d(${(-x * 22).toFixed(1)}px,${(-y * 16).toFixed(1)}px,0)`; }); };
    addEventListener('pointermove', onMove, { passive: true });
    return () => { removeEventListener('pointermove', onMove); cancelAnimationFrame(raf); };
  }, [reduce]);
  return <div className="bgfx" aria-hidden="true">
    <div className="par" ref={par}>{src && <div className={'photo ph-' + photo} style={{ backgroundImage: `url(${src})` }} />}</div>
    {!lite && <div className="aurora" />}
    <i className="blob b1" /><i className="blob b2" /><i className="blob b3" />
    <div className="motes">{motes.map((m, i) => <span key={i} style={{ left: m.left + '%', width: m.size * 2, height: m.size * 2, animationDuration: m.dur + 's', animationDelay: m.delay + 's', ['--dx' as string]: m.drift + 'px' }} />)}</div>
  </div>;
}
