// Estilo visual de esta página: '3d' (el juego normal), 'pixel' (demo 2.5D) o 'peluche' (demo de peluches).
// Lo fija el atributo data-estilo de <html>; cada demo es el mismo juego con otro estilo.
export const STYLE = ['pixel', 'peluche'].includes(document.documentElement.dataset.estilo) ? document.documentElement.dataset.estilo : '3d';
