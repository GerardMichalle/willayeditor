/* Aplica el tema guardado antes de pintar, para que el modo oscuro no parpadee en blanco al abrir.
   Va como archivo aparte porque la política de seguridad (CSP) no permite scripts dentro del HTML. */
;(function () {
  try {
    var guardado = localStorage.getItem('pliego-tema')
    var oscuro = guardado ? guardado === 'oscuro' : window.matchMedia('(prefers-color-scheme: dark)').matches
    if (oscuro) document.documentElement.classList.add('dark')
  } catch (e) {}
})()
