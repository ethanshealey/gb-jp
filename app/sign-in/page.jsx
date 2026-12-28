'use client';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '../logo.jsx';
import { OWNER } from '../../lib/owner.mjs';

// A page of its own because the emulators need security settings that cut off Google's sign-in window. See next.config.mjs.
export default function SignIn() {
  const cloud = useRef(null);
  const [ready, setReady] = useState(false), [message, setMessage] = useState('');
  // Loaded beforehand: browsers only allow the window if it opens right when the button is pressed.
  useEffect(() => {
    let stop;
    import('../../lib/cloud.mjs').then((c) => {
      cloud.current = c;
      setReady(true);
      stop = c.onUser((user) => {
        if (user?.uid === OWNER) location.replace('/'); // a full page load, to get the emulators' settings back
        else if (user) { setMessage("This app is private, and that account can't use it."); c.leave(); }
      });
    }, () => setMessage("Couldn't load sign-in. Check your connection and reload the page."));
    return () => stop?.();
  }, []);

  async function signIn() {
    setMessage('');
    try { await cloud.current.signIn(); } catch (e) { setMessage(e.message); }
  }
  return <main className="sign-in">
    <Logo />
    <p>Sign in and your games, saves and words will follow you to your other devices.</p>
    {message && <p className="error" role="alert">{message}</p>}
    <button type="button" className="chunky main" disabled={!ready} onClick={signIn}>Continue with Google</button>
    {process.env.NODE_ENV !== 'production' && <a href="/">Back to your games</a>}
  </main>;
}
