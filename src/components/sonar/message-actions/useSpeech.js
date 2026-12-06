'use client';

/**
 * useSpeech (Dec 6 2026): Read aloud for the message actions bar, on the browser's own speech
 * synthesis (no request, no key). `supported` is false on the server, in a browser without
 * speechSynthesis, or before mount, so the bar only offers Read aloud where it can play.
 * Speech stops when the text changes, when another bar starts, and on unmount.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export function useSpeech(text) {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const utter = useRef(null);

  useEffect(() => {
    setSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
  }, []);

  const stop = useCallback(() => {
    if (utter.current && typeof window !== 'undefined' && window.speechSynthesis) {
      utter.current.onend = null;
      utter.current.onerror = null;
      window.speechSynthesis.cancel();
    }
    utter.current = null;
    setSpeaking(false);
  }, []);

  const start = useCallback(() => {
    const words = String(text || '').trim();
    if (!words || typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new window.SpeechSynthesisUtterance(words);
    u.lang = document.documentElement.lang || 'en-US';
    u.rate = 1;
    const done = () => {
      if (utter.current === u) {
        utter.current = null;
        setSpeaking(false);
      }
    };
    u.onend = done;
    u.onerror = done;
    utter.current = u;
    window.speechSynthesis.speak(u);
    setSpeaking(true);
  }, [text]);

  /* A new answer (another version, a regenerate) never keeps reading the old one. */
  useEffect(() => stop, [text, stop]);

  return { supported, speaking, start, stop };
}

export default useSpeech;
