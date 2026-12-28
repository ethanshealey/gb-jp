import { Icon } from './icon-set.jsx';

// Pokémon games came in coloured cartridges; every other GBA game gets the usual grey. Keys are the start of the game's code.
const SHELLS = { AXV: '#a62a3e', AXP: '#2c55a8', BPE: '#1d8a5b', BPR: '#d0562f', BPG: '#5a9b3d' };
export const SYSTEMS = { gba: 'Game Boy Advance', n64: 'Nintendo 64' };

/** A game's cartridge, or an empty one to add a game. */
export const Cart = ({ rom }) => (rom ? <span className={`cart ${rom.system}`} style={{ '--shell': rom.system === 'gba' ? SHELLS[rom.code.slice(0, 3)] : undefined }}>
  <b aria-hidden="true">{SYSTEMS[rom.system].toUpperCase()}</b>
  {rom.picture ? <img src={rom.picture} alt="" /> : <i lang="ja">はじめる</i>}
</span> : <span className="cart empty"><i><Icon name="plus" /></i></span>);

/** The big one on the home screen. Tilts towards the pointer. */
export function Hero({ rom, onPlay }) {
  const [name, ...more] = rom.title.split(' - ');
  const tilt = (e) => {
    const box = e.currentTarget.getBoundingClientRect(), still = e.type === 'pointerleave' || e.pointerType === 'touch';
    e.currentTarget.style.setProperty('--x', still ? 0 : ((e.clientX - box.left) / box.width - 0.5).toFixed(3));
    e.currentTarget.style.setProperty('--y', still ? 0 : ((e.clientY - box.top) / box.height - 0.5).toFixed(3));
  };
  return <section className="hero" aria-label="Selected game" onPointerMove={tilt} onPointerLeave={tilt}>
    <div className="pitch" key={rom.file}>
      <p className="system">{SYSTEMS[rom.system]}</p>
      <h2>{name}{more.length > 0 && <small>{more.join(' - ')}</small>}</h2>
      <div className="start">
        <button type="button" className="chunky main" onClick={() => onPlay(rom)}><Icon name="play" /><span><span lang="ja">{rom.saved ? 'つづきから' : 'はじめる'}</span><small>{rom.saved ? 'Continue' : 'Start'}</small></span></button>
        {rom.scene && <figure><img src={rom.scene} alt="" /><figcaption>Where you left off</figcaption></figure>}
      </div>
    </div>
    <div className="stand" key={`${rom.file} cart`}><Cart rom={rom} /></div>
  </section>;
}
