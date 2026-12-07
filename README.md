# Pokelucha

Brawler 3D de criaturas elementales para el navegador. Local (hasta 4 en la misma pantalla, teclado o mandos) y online por código de sala.

## Publicarlo en la web

Es una web estática: no necesita servidor propio ni compilación. Sube la carpeta tal cual a cualquier hosting estático:

- **GitHub Pages:** sube estos archivos a un repositorio y activa Pages (Settings → Pages → rama `main`, carpeta raíz).
- **Netlify Drop:** arrastra la carpeta a https://app.netlify.com/drop.

## Cómo funciona el online

- En una web normal usa WebRTC con [PeerJS](https://peerjs.com/): los navegadores se conectan directamente y el servidor público de PeerJS solo sirve para que se encuentren. El anfitrión hace de centro de la sala, así que si cierra la pestaña, la sala se cierra.
- Dentro de claude.ai usa la capacidad `room` del artifact.
- Para pruebas en local: `python3 -m http.server` y abre `dev/dos-instancias.html` (dos instancias conectadas por BroadcastChannel) o `dev/dos-web.html` (dos instancias por PeerJS).

## Archivos

- `index.html`: interfaz, estilos y avisos legales.
- `js/data.js`: tipos, criaturas, arenas, dificultad de los bots.
- `js/game.js`: física, combate, bots, rondas, peligros y sincronización.
- `js/models.js`: modelos 3D hechos con primitivas.
- `js/net.js`: modos de red (claude.ai, PeerJS, pestañas).
- `js/main.js`: render, cámara, HUD, menús.
