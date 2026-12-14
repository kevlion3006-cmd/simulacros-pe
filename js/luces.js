/* Luces de la portada (código del usuario, adaptado a los botones reales):
   al pulsar "Comenzar" salen chispas con estela luminosa hacia "Iniciar
   sesión" y "Crear cuenta"; cuando cada chispa llega, ese botón recibe la
   clase .boton-iluminado (destello CSS de styles.css).
   El botón "Comenzar" no navega a ninguna parte: solo dispara la animación. */
document.addEventListener("DOMContentLoaded", () => {
  // Botones que disparan las luces: "Comenzar" (#heroStart) y los marcados
  // con data-luces (p. ej. "Iniciar" en la seccion Como funciona).
  const botones = [document.getElementById("heroStart"),
    ...[...document.querySelectorAll("[data-luces]")].filter(b => b.id !== "heroStart")].filter(Boolean);
  if (!botones.length) return;

  // Crear lienzo transparente sobre toda la pantalla
  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.top = "0";
  canvas.style.left = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.pointerEvents = "none"; // Permite hacer clic a través del canvas
  canvas.style.zIndex = "9999";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  let particulas = [];
  let animando = false;

  function ajustarTamano() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", ajustarTamano);
  ajustarTamano();

  function obtenerCentro(elemento) {
    const elementoRect = elemento.getBoundingClientRect();
    return {
      x: elementoRect.left + elementoRect.width / 2,
      y: elementoRect.top + elementoRect.height / 2
    };
  }

  function destello(el) {
    // Reinicia la animación CSS para que se repita en cada clic
    el.classList.remove("boton-iluminado");
    void el.offsetWidth;
    el.classList.add("boton-iluminado");
  }

  function lanzarLuces(origenEl) {
    // Se buscan en el momento: el topbar cambia al iniciar sesión
    const btnLogin = document.querySelector('.guest-actions a[href="#/entrar"]');
    const btnRegistro = document.querySelector('.guest-actions a[href="#/registro"]');
    // Destinos visibles (con sesión iniciada no se muestran)
    const destinos = [
      { el: btnLogin, color: "#facc15" },      // Amarillo
      { el: btnRegistro, color: "#4ade80" }    // Verde
    ].filter(d => d.el && d.el.offsetParent !== null);

    // Sin botones arriba a la vista: solo destello en el propio botón
    if (!destinos.length) { destello(origenEl); return; }

    const origen = obtenerCentro(origenEl);

    destinos.forEach((destino) => {
      destino.pos = obtenerCentro(destino.el);
      // Crea una ráfaga de 18 partículas por cada botón destino
      for (let i = 0; i < 18; i++) {
        particulas.push({
          x: origen.x + (Math.random() - 0.5) * 30,
          y: origen.y + (Math.random() - 0.5) * 15,
          targetX: destino.pos.x,
          targetY: destino.pos.y,
          targetEl: destino.el,
          color: destino.color,
          progreso: 0,
          velocidad: 0.02 + Math.random() * 0.015,
          curvaX: (Math.random() - 0.5) * 180,
          curvaY: -50 - Math.random() * 100,
          radio: 2.5 + Math.random() * 2.5,
          historial: []
        });
      }
    });

    if (!animando) {
      animando = true;
      animar();
    }
  }

  function animar() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let i = particulas.length - 1; i >= 0; i--) {
      const p = particulas[i];
      p.progreso += p.velocidad;

      if (p.progreso >= 1) {
        // Iluminar el botón destino al llegar
        destello(p.targetEl);
        particulas.splice(i, 1);
        continue;
      }

      // Movimiento curvo suave (Bezier cuadrática)
      const t = p.progreso;
      const controlX = (p.x + p.targetX) / 2 + p.curvaX;
      const controlY = (p.y + p.targetY) / 2 + p.curvaY;

      const actualX = (1 - t) * (1 - t) * p.x + 2 * (1 - t) * t * controlX + t * t * p.targetX;
      const actualY = (1 - t) * (1 - t) * p.y + 2 * (1 - t) * t * controlY + t * t * p.targetY;

      p.historial.push({ x: actualX, y: actualY });
      if (p.historial.length > 8) p.historial.shift();

      // Dibujar estela luminosa
      if (p.historial.length > 1) {
        ctx.beginPath();
        ctx.moveTo(p.historial[0].x, p.historial[0].y);
        for (let j = 1; j < p.historial.length; j++) {
          ctx.lineTo(p.historial[j].x, p.historial[j].y);
        }
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.radio;
        ctx.lineCap = "round";
        ctx.shadowBlur = 12;
        ctx.shadowColor = p.color;
        ctx.stroke();
      }

      // Dibujar cabeza brillante de la chispa
      ctx.beginPath();
      ctx.arc(actualX, actualY, p.radio, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }

    if (particulas.length > 0) {
      requestAnimationFrame(animar);
    } else {
      animando = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  botones.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      lanzarLuces(btn);
    });
  });
});
