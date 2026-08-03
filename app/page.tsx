import Script from "next/script";

export default function Home() {
  return (
    <main id="game-shell" aria-label="Temple Escape, juego de corredor 3D">
      <div id="viewport" aria-hidden="true" />

      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      <header id="hud" className="hud" aria-live="polite">
        <div className="hud-block hud-left">
          <span className="hud-label">RELIQUIAS</span>
          <strong id="relic-count">0</strong>
        </div>
        <div className="score-lockup">
          <span className="hud-label">PUNTUACIÓN</span>
          <strong id="score">000000</strong>
          <div className="score-rule" />
        </div>
        <div className="hud-block hud-right">
          <span className="hud-label">DISTANCIA</span>
          <strong><span id="distance">0</span> m</strong>
        </div>
      </header>

      <section id="start-screen" className="screen screen-visible" aria-labelledby="game-title">
        <div className="temple-mark" aria-hidden="true">
          <span />
          <i />
          <span />
        </div>
        <p className="eyebrow">UNA EXPEDICIÓN SIN RETORNO</p>
        <h1 id="game-title">TEMPLE<br /><em>ESCAPE</em></h1>
        <p className="intro-copy">
          El templo despierta. Cambia de carril, supera las trampas y recupera
          las reliquias antes de que la oscuridad te alcance.
        </p>
        <button id="start-button" className="primary-button" type="button">
          <span>ENTRAR AL TEMPLO</span>
          <b aria-hidden="true">→</b>
        </button>
        <p className="keyboard-hint"><kbd>↑</kbd> saltar &nbsp; <kbd>↓</kbd> deslizar &nbsp; <kbd>←</kbd><kbd>→</kbd> carril</p>
      </section>

      <section id="game-over-screen" className="screen" aria-labelledby="game-over-title" aria-hidden="true">
        <p className="eyebrow danger">LA EXPEDICIÓN TERMINÓ</p>
        <h2 id="game-over-title">EL TEMPLO<br />TE RECLAMÓ</h2>
        <div className="result-grid">
          <div><span>PUNTUACIÓN</span><strong id="final-score">0</strong></div>
          <div><span>MEJOR MARCA</span><strong id="best-score">0</strong></div>
        </div>
        <button id="restart-button" className="primary-button" type="button">
          <span>CORRER DE NUEVO</span>
          <b aria-hidden="true">↻</b>
        </button>
        <p className="keyboard-hint">Pulsa <kbd>R</kbd> para reiniciar</p>
      </section>

      <section id="error-screen" className="screen error-screen" role="alert" aria-hidden="true">
        <div className="error-symbol" aria-hidden="true">!</div>
        <p className="eyebrow danger">EL PORTAL NO RESPONDE</p>
        <h2>NO PUDIMOS ABRIR EL TEMPLO</h2>
        <p id="error-message">
          Tu navegador no pudo iniciar los gráficos 3D. Comprueba que WebGL esté
          habilitado o prueba con un navegador actualizado.
        </p>
        <button id="reload-button" className="secondary-button" type="button">RECARGAR EXPERIENCIA</button>
      </section>

      <div id="boot-status" className="boot-status" role="status">
        <span className="spinner" aria-hidden="true" />
        <span>Abriendo el templo…</span>
      </div>

      <div id="toast" className="toast" aria-live="polite" />

      <nav id="touch-controls" className="touch-controls" aria-label="Controles táctiles">
        <button type="button" data-action="left" aria-label="Cambiar al carril izquierdo">←</button>
        <button type="button" data-action="jump" aria-label="Saltar">↑</button>
        <button type="button" data-action="slide" aria-label="Deslizarse">↓</button>
        <button type="button" data-action="right" aria-label="Cambiar al carril derecho">→</button>
      </nav>

      <noscript>
        <div className="noscript-message">Temple Escape necesita JavaScript para iniciar la aventura.</div>
      </noscript>

      <Script id="temple-escape" src="/temple-escape.js" type="module" strategy="afterInteractive" />
    </main>
  );
}
