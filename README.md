# Temple Escape

Juego 3D de corredor infinito para navegador, ambientado en un templo ancestral. Está construido con Three.js y WebGL, con iluminación dinámica, niebla, obstáculos, reliquias, audio sintetizado y dificultad progresiva.

## Jugar sin instalar nada

Descarga [`Temple-Escape.html`](./Temple-Escape.html) y ábrelo con doble clic en Chrome, Edge o Firefox.

Esta edición contiene el motor 3D, los estilos, el audio y toda la lógica dentro de un único archivo. No requiere servidor ni conexión a internet.

## Controles

| Acción | Teclado |
| --- | --- |
| Cambiar de carril | `←` / `→` |
| Saltar | `↑` |
| Deslizarse | `↓` |
| Reiniciar | `R` |

También incluye controles táctiles para dispositivos móviles.

## Características

- Escenario 3D procedural con materiales PBR, niebla y partículas.
- Antorchas con luces puntuales y parpadeo dinámico.
- Tres carriles, trampas de salto, obstáculos de deslizamiento y bloqueos laterales.
- Sistema de puntuación, distancia, reliquias y mejor marca local.
- Efectos y música minimalista generados con Web Audio API.
- Pantallas de inicio, Game Over y recuperación amigable ante fallos de WebGL.
- Diseño adaptable para escritorio y móvil.

## Desarrollo

Requiere Node.js 22 o superior.

```bash
npm install
npm run dev
```

Validación completa:

```bash
npm test
```

## Tecnologías

- Three.js 0.180.0
- WebGL 2
- Web Audio API
- React / vinext
- CSS moderno
