'use client';
import { useEffect, useState } from 'react';
import { Icon } from './icon-set.jsx';

const KEYS = {
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  KeyX: 'A', KeyZ: 'B', KeyA: 'L', KeyS: 'R', Enter: 'Start', Backspace: 'Select',
};
// The arrow keys push the N64's stick.
const N64_KEYS = {
  ...KEYS, ArrowUp: 'StickUp', ArrowDown: 'StickDown', ArrowLeft: 'StickLeft', ArrowRight: 'StickRight',
  KeyA: 'Z', KeyQ: 'L', KeyI: 'C▲', KeyJ: 'C◀', KeyK: 'C▼', KeyL: 'C▶', Backspace: undefined,
};
// By position, as on a DS: the right button is A and the bottom one is B.
const PAD = { 0: 'B', 1: 'A', 4: 'L', 5: 'R', 8: 'Select', 9: 'Start', 12: 'Up', 13: 'Down', 14: 'Left', 15: 'Right' };
// The left trigger is Z, and the right stick or the two spare buttons are the C buttons.
const N64_PAD = { ...PAD, 2: 'C◀', 3: 'C▲', 6: 'Z', 7: 'R', 8: 'L' };

/** Keyboard and controller. `hold(name, down)` presses or releases a game button. For an N64 game, `tilt(x, y)` moves its stick. Returns whether a controller is connected. */
export function useKeysAndPad(hold, active, tilt) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const check = () => setConnected(navigator.getGamepads().some(Boolean));
    addEventListener('gamepadconnected', check);
    addEventListener('gamepaddisconnected', check);
    return () => { removeEventListener('gamepadconnected', check); removeEventListener('gamepaddisconnected', check); };
  }, []);
  useEffect(() => {
    if (!active) return;
    const held = new Set();
    const set = (name, down) => { if (held.has(name) !== down) { held[down ? 'add' : 'delete'](name); hold(name, down); } };
    const onKey = (e) => {
      const name = (tilt ? N64_KEYS : KEYS)[e.code], down = e.type === 'keydown';
      if (!name || (down && (e.ctrlKey || e.metaKey || e.altKey))) return;
      if (down && e.code === 'Enter' && e.target.closest('button, summary, input')) return; // it presses that button instead
      e.preventDefault();
      set(name, down);
    };
    const release = () => [...held].forEach((name) => set(name, false));
    let frame, before = new Set(), tilted = '0,0';
    const poll = () => {
      const now = new Set();
      for (const pad of navigator.getGamepads()) {
        if (!pad) continue;
        const names = tilt ? N64_PAD : PAD;
        for (const i in names) if (pad.buttons[i]?.pressed) now.add(names[i]);
        const [x = 0, y = 0, cx = 0, cy = 0] = pad.axes;
        if (tilt) {
          const [tx, ty] = Math.hypot(x, y) > 0.12 ? [x, y] : [0, 0]; // sticks rarely rest at exactly zero
          if (`${tx},${ty}` !== tilted) { tilted = `${tx},${ty}`; tilt(tx, ty); }
          if (cx < -0.5) now.add('C◀'); else if (cx > 0.5) now.add('C▶');
          if (cy < -0.5) now.add('C▲'); else if (cy > 0.5) now.add('C▼');
          continue;
        }
        if (x < -0.5) now.add('Left'); else if (x > 0.5) now.add('Right');
        if (y < -0.5) now.add('Up'); else if (y > 0.5) now.add('Down');
      }
      for (const name of now) if (!before.has(name)) set(name, true);
      for (const name of before) if (!now.has(name)) set(name, false);
      before = now;
      frame = requestAnimationFrame(poll);
    };
    poll();
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    addEventListener('blur', release);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      removeEventListener('blur', release);
      release();
      if (tilted !== '0,0') tilt(0, 0);
    };
  }, [hold, active, tilt]);
  return connected;
}

// A short buzz for each press, where the browser can: Chrome and others on Android. For iPhones, see `Key`.
const buzz = () => navigator.vibrate?.(15);

// Drawn, because an iPhone shows some of these characters as emoji.
const C_ARROWS = { 'C▲': 'up', 'C◀': 'left', 'C▼': 'down', 'C▶': 'right' };

/** One on-screen button. An iPhone only ticks when a finger taps a real switch, so an unseen one covers the button. The tick comes on release. */
export function Key({ name, hold, className = '' }) {
  const set = (down) => (e) => {
    if (down) { e.target.setPointerCapture(e.pointerId); buzz(); } // not currentTarget: the switch must get the tap
    e.currentTarget.toggleAttribute('data-down', down);
    hold(name, down);
  };
  const arrow = C_ARROWS[name];
  return <button type="button" tabIndex={-1} className={`key ${className}`} aria-label={`${arrow ? `C ${arrow}` : name} button`} data-key={name}
    onPointerDown={set(true)} onLostPointerCapture={set(false)}>{arrow ? <Icon name={arrow} /> : name}<input type="checkbox" switch="" tabIndex={-1} aria-hidden="true" /></button>;
}

/** The N64's stick: drag from anywhere inside it. */
export function Stick({ tilt }) {
  const move = (e) => {
    const pad = e.currentTarget, box = pad.getBoundingClientRect(), reach = box.width * 0.34;
    let x = 0, y = 0;
    if (e.type !== 'lostpointercapture') {
      x = (e.clientX - box.left - box.width / 2) / reach;
      y = (e.clientY - box.top - box.height / 2) / reach;
      const far = Math.max(1, Math.hypot(x, y));
      x /= far; y /= far;
    }
    pad.firstChild.style.translate = `${x * reach}px ${y * reach}px`;
    tilt(x, y);
  };
  return <div className="stick" role="img" aria-label="Stick. On a keyboard, use the arrow keys."
    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
    onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }}
    onLostPointerCapture={move}><i /></div>;
}

/** The direction pad: one touch area, so a thumb can slide between directions. */
export function DPad({ hold }) {
  const move = (e) => {
    const pad = e.currentTarget, box = pad.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5, y = (e.clientY - box.top) / box.height - 0.5;
    const held = e.type !== 'lostpointercapture' && Math.hypot(x, y) > 0.1;
    // Each direction covers a bit more than a quarter turn, so corners press two.
    const wide = 0.42;
    const on = { Left: held && -x > Math.abs(y) * wide, Right: held && x > Math.abs(y) * wide, Up: held && -y > Math.abs(x) * wide, Down: held && y > Math.abs(x) * wide };
    for (const name in on) {
      const attribute = `data-${name.toLowerCase()}`;
      if (pad.hasAttribute(attribute) !== on[name]) { pad.toggleAttribute(attribute, on[name]); hold(name, on[name]); if (on[name]) buzz(); }
    }
  };
  return <div className="dpad" role="img" aria-label="Direction pad. On a keyboard, use the arrow keys."
    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
    onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }}
    onLostPointerCapture={move}>
    <svg viewBox="0 0 132 132" aria-hidden="true">
      <defs>
        <linearGradient id="pad" x2="0" y2="1"><stop stopColor="#4b4658" /><stop offset="1" stopColor="#1f1c27" /></linearGradient>
        <radialGradient id="dish"><stop stopColor="#1b1822" /><stop offset="1" stopColor="#3a3546" /></radialGradient>
      </defs>
      <path className="cross" fill="url(#pad)" d="M55 2h22a11 11 0 0 1 11 11v31h31a11 11 0 0 1 11 11v22a11 11 0 0 1-11 11H88v31a11 11 0 0 1-11 11H55a11 11 0 0 1-11-11V88H13A11 11 0 0 1 2 77V55a11 11 0 0 1 11-11h31V13A11 11 0 0 1 55 2z" />
      <circle cx="66" cy="66" r="15" fill="url(#dish)" />
      <path className="up" d="M66 14l11 17H55z" /><path className="down" d="M66 118l-11-17h22z" />
      <path className="left" d="M14 66l17-11v22z" /><path className="right" d="M118 66l-17 11V55z" />
    </svg></div>;
}
