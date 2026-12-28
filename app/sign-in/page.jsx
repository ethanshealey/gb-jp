'use client';
import { useEffect, useRef, useState } from 'react';

// A page of its own because the emulators need security settings that cut off Google's sign-in window. See next.config.mjs.
export default function SignIn() {
  const cloud = useRef(null);
  const [ready, setReady] = useState(false), [message, setMessage] = useState('');
  // Loaded beforehand: browsers only allow the window if it opens right when the button is pressed.
  useEffect(() => { import('../../lib/cloud.mjs').then((c) => { cloud.current = c; setReady(true); }, () => setMessage("Couldn't load sign-in. Check your connection and reload the page.")); }, []);

  async function signIn() {
    setMessage('');
    try {
      if (await cloud.current.signIn()) location.assign('/'); // a full page load, to get the emulators' settings back
    } catch (e) { setMessage(e.message); }
  }
  return <main className="sign-in">
    <h1 className="logo">gb-jp</h1>
    <p>Sign in and your games, saves and words will follow you to your other devices.</p>
    {message && <p className="error" role="alert">{message}</p>}
    <button type="button" className="chunky main" disabled={!ready} onClick={signIn}>Continue with Google</button>
    <a href="/">Back to your games</a>
  </main>;
}
