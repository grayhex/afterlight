'use client';

import { useSyncExternalStore } from 'react';
import { FileText, KeyRound, LockKeyhole, Moon, ShieldCheck, Sun, Users } from 'lucide-react';

export function Brand() {
  return (
    <span className="brand">
      <svg
        width="43"
        height="43"
        viewBox="0 0 44 44"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden
      >
        <circle cx="22" cy="22" r="19.5" />
        <circle cx="27" cy="13" r="2.2" fill="currentColor" />
        <path d="M1 25Q20 5 43 25M7 34H37" />
      </svg>
      Afterlight
    </span>
  );
}

function subscribe(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

export function Theme() {
  const light = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme === 'light',
    () => false,
  );
  function change(value: boolean) {
    const theme = value ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('afterlight.theme', theme);
    } catch {
      /* Настройка действует до перезагрузки. */
    }
  }
  return (
    <div className="theme" role="group" aria-label="Оформление">
      <button aria-label="Светлая тема" aria-pressed={light} onClick={() => change(true)}>
        <Sun />
      </button>
      <button aria-label="Тёмная тема" aria-pressed={!light} onClick={() => change(false)}>
        <Moon />
      </button>
    </div>
  );
}

export function Orbits() {
  return (
    <div className="orbits" aria-hidden>
      <svg className="trajectories" viewBox="0 0 600 300" fill="none" stroke="currentColor">
        {[
          [-18, 263, 75],
          [15, 237, 102],
          [51, 221, 107],
          [75, 172, 136],
        ].map(([angle, rx, ry]) => (
          <ellipse key={angle} cx="320" cy="150" rx={rx} ry={ry} transform={`rotate(${angle} 320 150)`} />
        ))}
        {Array.from({ length: 92 }, (_, i) => (
          <circle
            key={i}
            cx={70 + ((i * 271) % 491)}
            cy={(i * i * 13 + 23 * i) % 293}
            r={i % 4 === 0 ? 1.65 : 0.85}
            stroke="none"
            fill="currentColor"
          />
        ))}
      </svg>
      <span className="planet">
        <LockKeyhole />
      </span>
      <span className="satellite people">
        <Users />
      </span>
      <span className="satellite key">
        <KeyRound />
      </span>
      <span className="satellite file">
        <FileText />
      </span>
    </div>
  );
}

export function Hero() {
  return (
    <section className="hero">
      <Orbits />
      <div>
        <p className="eyebrow">Важное — в надёжных руках</p>
        <h2>Сохраните то, что имеет значение.</h2>
        <p>Храните важные данные и определяйте, кому и при каких условиях будет предоставлен доступ к ним.</p>
        <strong>
          <ShieldCheck /> Доступ по вашему сценарию
        </strong>
      </div>
    </section>
  );
}
