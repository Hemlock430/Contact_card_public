"use client";

import Topography from "@/components/public/Topography";

/**
 * CardNotFound — the full-screen page shown when a QR code or share link does
 * not lead to a published contact card (expired, deleted, wrong link, or a
 * draft). Animated topographic lines behind a calm message, with a link to
 * the V-Chitra website pinned to the bottom.
 *
 * Self-styled (the public pages don't load the admin/Tailwind CSS).
 */
export default function CardNotFound({
  title = "Contact card not found",
  message = "The QR code may have expired or been deleted.",
  hint = "Please ask the person who shared it with you for a fresh link.",
}: {
  title?: string;
  message?: string;
  hint?: string;
}) {
  return (
    <main className="cnf-root">
      <style>{CSS}</style>

      <div className="cnf-bg" aria-hidden="true">
        <Topography
          color="#4f7cff"
          lineCount={22}
          lineWidth={1.2}
          elevation={1}
          foreground={0.2}
          tilt={32}
          speed={0.25}
          direction="forward"
          glow={0.6}
          depthOfField={0.4}
          fog={0.35}
          hoverEffect="lift"
          clickEffect="pulse"
          majorLines
          scale={1}
          detail={0.35}
          morph={0.2}
          brightness={1}
          markers="none"
          glitch={0}
          opacity={1}
          mouseInteraction
          mouseRadius={1}
          mouseStrength={0.6}
          trail={0.3}
          parallax={0.5}
          intro
          lightMode={false}
        />
      </div>
      <div className="cnf-shade" aria-hidden="true" />

      <section className="cnf-content" role="alert" aria-live="polite">
        <div className="cnf-icon">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/logo/v-chitra-logo.png" alt="V-Chitra" className="cnf-logo" />
        </div>
        <p className="cnf-eyebrow">Link unavailable</p>
        <h1 className="cnf-title">{title}</h1>
        <p className="cnf-message">{message}</p>
        {hint ? <p className="cnf-hint">{hint}</p> : null}
      </section>

      <footer className="cnf-footer">
        <a className="cnf-visit" href="https://www.v-chitra.com" target="_blank" rel="noopener noreferrer">
          <span>Visit</span>
          <strong>www.v-chitra.com</strong>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </a>
      </footer>
    </main>
  );
}

const CSS = `
.cnf-root {
  position: relative;
  min-height: 100vh;
  min-height: 100svh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background:
    radial-gradient(ellipse 80% 60% at 50% 0%, #0b1740 0%, rgba(11, 23, 64, 0) 70%),
    #03050b;
  color: #e9eefc;
  font-family: var(--font-poppins), system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
}
.cnf-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
}
/* Soft dark pool behind the text so it stays readable over the moving lines. */
.cnf-shade {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    radial-gradient(ellipse 55% 42% at 50% 46%, rgba(3, 5, 11, 0.78) 0%, rgba(3, 5, 11, 0.45) 55%, rgba(3, 5, 11, 0) 100%),
    linear-gradient(to bottom, rgba(3, 5, 11, 0) 70%, rgba(3, 5, 11, 0.7) 100%);
}
.cnf-content {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 560px;
  padding: 32px 24px 96px;
  text-align: center;
  pointer-events: none;
}
.cnf-icon {
  width: 84px;
  height: 84px;
  margin: 0 auto 22px;
  display: grid;
  place-items: center;
  border-radius: 20px;
  background: rgba(79, 124, 255, 0.1);
  border: 1px solid rgba(143, 176, 255, 0.28);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
.cnf-logo {
  height: 44px;
  width: auto;
  object-fit: contain;
  filter: brightness(0) invert(1); /* white logo on the dark page */
}
.cnf-eyebrow {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: #8fb0ff;
}
.cnf-title {
  margin: 0 0 14px;
  font-size: clamp(30px, 6vw, 48px);
  line-height: 1.1;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: #ffffff;
}
.cnf-message {
  margin: 0 auto 10px;
  max-width: 440px;
  font-size: clamp(15px, 2.4vw, 18px);
  line-height: 1.6;
  color: #c7d2ee;
  text-wrap: balance;
}
.cnf-hint {
  margin: 0 auto;
  max-width: 420px;
  font-size: 14px;
  line-height: 1.6;
  color: #8793b3;
  text-wrap: balance;
}
.cnf-footer {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 3;
  display: flex;
  justify-content: center;
  padding: 0 16px 28px;
}
.cnf-visit {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 11px 20px;
  border-radius: 999px;
  font-size: 14px;
  color: #c7d2ee;
  text-decoration: none;
  background: rgba(10, 16, 36, 0.6);
  border: 1px solid rgba(143, 176, 255, 0.28);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  transition: border-color 0.2s, background 0.2s, color 0.2s;
}
.cnf-visit strong { font-weight: 600; color: #ffffff; }
.cnf-visit:hover,
.cnf-visit:focus-visible {
  border-color: rgba(143, 176, 255, 0.7);
  background: rgba(79, 124, 255, 0.18);
  outline: none;
}
.cnf-visit svg { transition: transform 0.2s; }
.cnf-visit:hover svg { transform: translateX(3px); }
@media (prefers-reduced-motion: reduce) {
  .cnf-visit svg { transition: none; }
}
`;
