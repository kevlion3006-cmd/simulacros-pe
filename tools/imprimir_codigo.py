"""Une todo el codigo fuente del proyecto en un PDF listo para imprimir.

Uso:
    python tools/imprimir_codigo.py                 # todo el proyecto -> PDF
    python tools/imprimir_codigo.py --parte frontend # solo index/css/js
    python tools/imprimir_codigo.py --parte backend   # solo backend/
    python tools/imprimir_codigo.py --sin-color       # en blanco y negro (menos tinta)
    python tools/imprimir_codigo.py --sin-pdf         # solo el HTML (lo imprimes tu)

El PDF queda en la raiz del proyecto como Simulacros-PE-codigo.pdf.
Requiere Chrome o Edge instalados (se usa para pasar el HTML a PDF) y
pygments para el coloreado (pip install pygments); sin pygments imprime
en blanco y negro igual.
"""
import argparse
import html
import re
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

# Resaltado de sintaxis: si pygments no esta instalado se imprime en negro.
try:
    from pygments import highlight as _resaltar
    from pygments.formatters import HtmlFormatter as _Formato
    from pygments.lexers import TextLexer as _Texto
    from pygments.lexers import guess_lexer_for_filename as _adivinar
    from pygments.util import ClassNotFound as _NoEncontrado

    PYGMENTS = True
except ImportError:  # pragma: no cover
    PYGMENTS = False

# Orden de lectura: primero como se ve el proyecto (front), luego el servidor.
ARCHIVOS_FRONT = ["index.html", "styles.css"]
ARCHIVOS_BACKEND = [
    "backend/main.py",
    "backend/planes.py",
    "backend/ayudas.py",
    "backend/rutas_admin.py",
    "backend/auth.py",
    "backend/database.py",
    "backend/seed.py",
    "backend/iniciar_bd.py",
    "backend/esquema.sql",
    "backend/schema.sql",
    "backend/requirements.txt",
]
ARCHIVOS_RAIZ = ["serve.py", "sw.js", "manifest.webmanifest", "robots.txt", "render.yaml"]


def archivos_de(parte):
    """Lista (ruta relativa, Path) de los archivos que entran en el PDF."""
    elegidos = []
    if parte in ("todo", "frontend"):
        elegidos += ARCHIVOS_FRONT
        # js en el mismo orden en que index.html los carga
        html_txt = (RAIZ / "index.html").read_text(encoding="utf-8")
        elegidos += re.findall(r'<script src="(js/[^"]+)"', html_txt)
        if parte == "frontend":
            elegidos.append("serve.py")
    if parte in ("todo", "backend"):
        elegidos += ARCHIVOS_BACKEND
    if parte == "todo":
        elegidos += ARCHIVOS_RAIZ
        elegidos += sorted(str(p.relative_to(RAIZ)) for p in (RAIZ / "tools").glob("*.py"))

    pares, vistos = [], set()
    for rel in elegidos:
        ruta = RAIZ / rel
        if rel in vistos or not ruta.is_file():
            continue
        vistos.add(rel)
        pares.append((rel, ruta))
    return pares


def linea(n, texto):
    """Una linea numerada; el texto se envuelve sin perder codigo."""
    # OJO: la clase del numero es .ln, no .n: Pygments usa .n por los
    # identificadores y un choque aqui metia espacios de mas en el codigo.
    return (
        f'<div class="l"><span class="ln">{n}</span>'
        f'<span class="t">{html.escape(texto) or "&nbsp;"}</span></div>'
    )


def cuerpo_color(rel, contenido):
    """Codigo coloreado por pygments, con el numero de linea en cada linea."""
    try:
        lexer = _adivinar(rel, contenido)
    except _NoEncontrado:
        lexer = _Texto()
    return _resaltar(contenido, lexer, _Formato(linenos="inline", cssclass="highlight"))


def bloque(rel, contenido, color):
    lineas = contenido.splitlines()
    if color and PYGMENTS:
        cuerpo = cuerpo_color(rel, contenido)
    else:
        cuerpo = '<div class="cod">' + "\n".join(
            linea(i, t) for i, t in enumerate(lineas, 1)
        ) + "</div>"
    return (
        f'<section class="file">'
        f'<h2>{html.escape(rel)} <span class="meta">{len(lineas)} lineas</span></h2>'
        f"{cuerpo}</section>"
    )


def construir_html(pares, color=True):
    portada = (
        "<section class='portada'>"
        "<h1>Simulacros PE &mdash; codigo fuente</h1>"
        f"<p>Impreso el {date.today().isoformat()} &middot; {RAIZ.name}"
        + (" &middot; con colores" if color and PYGMENTS else " &middot; blanco y negro")
        + "</p>"
        "<ul class='indice'>"
        + "".join(
            f"<li>{html.escape(rel)} <span>{sum(1 for _ in open(r, encoding='utf-8', errors='replace'))} lineas</span></li>"
            for rel, r in pares
        )
        + "</ul></section>"
    )
    bloques = []
    for rel, ruta in pares:
        try:
            contenido = ruta.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            contenido = ruta.read_text(encoding="latin-1")
        bloques.append(bloque(rel, contenido, color))

    # Estilos de pygments (los colores de cada token) debajo de los mios, para
    # que mis reglas de impresion puedan sobrescribir los suyos.
    css_pyg = ""
    if color and PYGMENTS:
        css_pyg = _Formato().get_style_defs(".highlight")

    return """<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>Simulacros PE - codigo fuente</title><style>
@page { size: A4; margin: 14mm 12mm; }
* { box-sizing: border-box; }
body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; }
h1 { font-size: 26pt; margin: 0 0 6mm; }
h2 { font-size: 12pt; margin: 0 0 3mm; padding-bottom: 2mm;
     border-bottom: 1.5pt solid #111; break-after: avoid; }
h2 .meta { font-weight: normal; font-size: 9pt; color: #666; }
.portada { padding-top: 10mm; }
.portada p { color: #555; font-size: 11pt; }
.indice { list-style: none; padding: 0; margin-top: 8mm; font-size: 10pt; }
.indice li { padding: 1.4mm 0; border-bottom: .5pt dotted #bbb; }
.indice span { float: right; color: #777; }
.file { break-before: page; }
.cod { font-family: "Consolas", "Courier New", monospace; font-size: 8.6pt;
       line-height: 1.32; }
.l { display: flex; }
.ln { flex: 0 0 9mm; text-align: right; padding-right: 2.5mm; color: #9a9a9a;
      -webkit-user-select: none; }
.t { flex: 1; white-space: pre-wrap; word-break: break-word; }
""" + css_pyg + """
/* Lo mio, al final: el codigo coloreado usa la misma letra, tamano y paginacion
   que la version en blanco y negro. Tres arreglos sobre los estilos de
   pygments: sin gris de fondo (tinta de mas), sin el borde rojo de "error"
   (falsa alarma del resaltador) y con la columna de numeros de linea fija,
   para que las lineas que se parten sigan arrancando bajo el codigo y no
   debajo de los numeros. */
.highlight { background: none; }
.highlight .err { border: none; }
.highlight pre { font-family: "Consolas", "Courier New", monospace;
  font-size: 8.6pt; line-height: 1.35; margin: 0; padding-left: 11mm;
  white-space: pre-wrap; word-break: break-word; }
.highlight span.linenos { color: #9a9a9a; background: none !important;
  display: inline-block; box-sizing: border-box; width: 11mm;
  margin-left: -11mm; text-align: right;
  padding: 0 2.5mm 0 0 !important; -webkit-user-select: none; }
</style></head><body>
""" + portada + "\n".join(bloques) + "</body></html>"


def navegador():
    """Chrome o Edge, para pasar el HTML a PDF."""
    candidatos = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for c in candidatos:
        if Path(c).is_file():
            return c
    return None


def main():
    ap = argparse.ArgumentParser(description="Genera un PDF con todo el codigo del proyecto.")
    ap.add_argument("--parte", choices=["todo", "frontend", "backend"], default="todo")
    ap.add_argument("--sin-color", action="store_true", help="Sin resaltado (menos tinta).")
    ap.add_argument("--sin-pdf", action="store_true", help="Solo genera el HTML.")
    ap.add_argument("--salida", default=None, help="Ruta del PDF de salida.")
    args = ap.parse_args()

    pares = archivos_de(args.parte)
    if not pares:
        print("No hay archivos para imprimir.")
        return 1

    color = not args.sin_color
    if color and not PYGMENTS:
        print("Aviso: no esta instalado pygments; se imprime en blanco y negro.")
        print("       (pip install pygments)")
        color = False

    marca = "" if args.parte == "todo" else "-" + args.parte
    salida = Path(args.salida) if args.salida else RAIZ / f"Simulacros-PE-codigo{marca}.pdf"
    documento = construir_html(pares, color)

    with tempfile.NamedTemporaryFile(
        "w", suffix=".html", encoding="utf-8", delete=False, dir=tempfile.gettempdir()
    ) as f:
        f.write(documento)
        html_path = Path(f.name)

    total = sum(
        len(r.read_text(encoding="utf-8", errors="replace").splitlines()) for _, r in pares
    )
    print(f"Archivos: {len(pares)}  |  Lineas: {total}  |  "
          f"{'con colores' if color else 'blanco y negro'}")
    print(f"HTML: {html_path}")

    if args.sin_pdf:
        print("Abre ese archivo en el navegador y usa Imprimir (Ctrl+P) -> Guardar como PDF.")
        return 0

    exe = navegador()
    if not exe:
        print("No encontre Chrome ni Edge; abre el HTML e imprimelo a mano (Ctrl+P).")
        return 1

    cmd = [
        exe, "--headless=new", "--disable-gpu", "--no-sandbox",
        "--no-pdf-header-footer",
        f"--print-to-pdf={salida}",
        html_path.as_uri(),
    ]
    salida.unlink(missing_ok=True)   # Chrome se queja si el archivo ya existe
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    except subprocess.TimeoutExpired:
        print("Tardo demasiado el navegador; abre el HTML e imprimelo a mano (Ctrl+P).")
        return 1
    if not salida.is_file():
        print("El navegador no genero el PDF. Detalle:")
        print(proc.stderr[-800:] or proc.stdout[-800:])
        return 1

    mb = salida.stat().st_size / 1024 / 1024
    print(f"PDF listo: {salida}  ({mb:.1f} MB)")
    print("Para imprimir: doble cara si tu impresora lo permite (queda ~la mitad de hojas).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
