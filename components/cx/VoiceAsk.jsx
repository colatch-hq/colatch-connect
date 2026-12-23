"use client";
// One search box you can type into or speak into (English, Hindi or Hinglish), for phones first.
// Voice uses the browser's built-in speech recognition (Chrome, Edge, Safari on iPhone and Android). Colatch never
// records audio; the browser may send the sound to its own speech service (Google or Apple) to turn it into text.
// After speaking, the words appear in the box so the person can fix them, then taps Search. Where the browser has no speech recognition, the mic hides and
// the box works as plain typing. The text is sent as ?ask=… and the server splits it into the finder's fields
// (lib/net/aisearch.ts splitAsk), so voice and typing go through exactly the same search.
//
// <VoiceAsk action="/team/creators" name="ask" placeholder="…" defaultValue="" submitOnVoice />
// Children (the submit button) sit at the right end of the bar in dictate mode.
// mode="dictate" fills a textarea instead (used for the Discovery brief) and never submits on its own.
import { useEffect, useRef, useState } from "react";

const LANGS = [["en-IN", "English"], ["hi-IN", "हिंदी"]];

function getRecognizer() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export default function VoiceAsk({
  action, name = "ask", placeholder = "", defaultValue = "", submitOnVoice = false, mode = "search",
  label = "Search", button = "Search", rows = 3, maxLength = 300, hidden = null, children = null,
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState("en-IN");
  const [note, setNote] = useState("");
  const [value, setValue] = useState(defaultValue || "");
  const recRef = useRef(null);
  const formRef = useRef(null);
  const finalRef = useRef("");

  useEffect(() => {
    setSupported(!!getRecognizer());
    try { const l = localStorage.getItem("cx-voice-lang"); if (l) setLang(l); } catch {}
  }, []);

  function stop() { try { recRef.current?.stop(); } catch {} }

  function start() {
    const R = getRecognizer();
    if (!R) return;
    if (listening) { stop(); return; }
    const rec = new R();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    finalRef.current = "";
    const base = mode === "dictate" && value ? value.trimEnd() + " " : "";
    rec.onstart = () => { setListening(true); setNote("Listening… say who you need"); };
    rec.onresult = (e) => {
      let interim = "", fin = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += t; else interim += t;
      }
      if (fin) finalRef.current += fin;
      setValue((base + finalRef.current + interim).slice(0, maxLength));
    };
    rec.onerror = (e) => {
      const msg = {
        "not-allowed": "Microphone blocked. Allow the mic for this site in your browser settings.",
        "service-not-allowed": "Voice isn't allowed in this browser. Type instead.",
        "no-speech": "Didn't hear anything. Tap the mic and speak again.",
        "audio-capture": "No microphone found.",
        "network": "Voice needs an internet connection.",
      }[e.error] || "Voice didn't work. Type instead.";
      setNote(msg);
    };
    rec.onend = () => {
      setListening(false);
      const said = (base + finalRef.current).trim();
      if (!said) return;
      setValue(said.slice(0, maxLength));
      if (mode === "search" && submitOnVoice) {
        setNote(`Searching: “${said.slice(0, 80)}”`);
        // Let React write the value into the input before submitting.
        setTimeout(() => formRef.current?.requestSubmit(), 50);
      } else setNote(mode === "search" ? "Check the words, fix anything, then tap Search." : "Check the words, fix anything, then tap Find creators.");
    };
    recRef.current = rec;
    try { rec.start(); } catch { setNote("Voice didn't start. Try again."); }
  }

  function pickLang(l) {
    setLang(l);
    try { localStorage.setItem("cx-voice-lang", l); } catch {}
  }

  const mic = supported && (
    <span className="cx-voice">
      <button type="button" className={`cx-mic${listening ? " on" : ""}`} onClick={start}
        aria-label={listening ? "Stop listening" : "Speak your search"} aria-pressed={listening} title="Speak">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </button>
      <span className="cx-voice-lang" role="group" aria-label="Voice language">
        {LANGS.map(([code, txt]) => (
          <button key={code} type="button" className={lang === code ? "on" : ""} onClick={() => pickLang(code)} aria-pressed={lang === code}>{txt}</button>
        ))}
      </span>
    </span>
  );

  if (mode === "dictate") {
    return (
      <><div className="cx-dictate">
        <textarea name={name} rows={rows} maxLength={maxLength} required placeholder={placeholder} aria-label={label}
          value={value} onChange={(e) => setValue(e.target.value)} />
        <div className="cx-dictate-bar">{mic}{children && <span className="cx-go">{children}</span>}</div>
      </div>{note && <small className="cx-voice-note cx-dictate-n" aria-live="polite">{note}</small>}</>
    );
  }

  return (
    <form ref={formRef} className="cx-ask" method="get" action={action} role="search">
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="cx-ask-row">
        <label className="cx-sr" htmlFor={`ask-${name}`}>{label}</label>
        <input id={`ask-${name}`} name={name} type="search" autoComplete="off" enterKeyHint="search" maxLength={maxLength}
          placeholder={placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
        {mic}
        <button className="cx-btn pri" type="submit">{button}</button>
      </div>
      {note && <small className="cx-voice-note" aria-live="polite">{note}</small>}
    </form>
  );
}
