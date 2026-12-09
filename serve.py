import http.server
import socketserver
import os

PORT = 8080
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)
        self._content_type_fijo = False

    def send_header(self, keyword, value):
        # Guarda si el archivo ya trae su Content-Type (text/css, js, png...).
        if keyword.lower() == "content-type":
            self._content_type_fijo = True
        super().send_header(keyword, value)

    def end_headers(self):
        # Solo se completa el de HTML cuando no vino otro: si se manda dos
        # (p. ej. "text/css, text/html") el navegador rechaza el archivo y
        # la página queda sin estilos.
        if not self._content_type_fijo:
            self.send_header('Content-Type', 'text/html; charset=utf-8')
        super().end_headers()

class Servidor(socketserver.TCPServer):
    # Al cerrar, Windows deja el puerto en TIME_WAIT: sin esto, reiniciar el
    # servidor enseguida falla con "Solo se permite un uso de cada dirección".
    allow_reuse_address = True


with Servidor(("", PORT), Handler) as httpd:
    print(f"Servidor corriendo en http://localhost:{PORT}")
    httpd.serve_forever()