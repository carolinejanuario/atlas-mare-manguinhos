"""Abre o atlas num servidor local (http://localhost:8765), sem cache,
para ver as mudanças assim que salvar um arquivo.

Uso:  python scripts/servidor_local.py
(Também dá para abrir docs/index.html com dois cliques; o servidor só evita cache.)
"""
import functools
import http.server
import sys
from pathlib import Path

PASTA = Path(__file__).resolve().parents[1] / "docs"
PORTA = int(sys.argv[1]) if len(sys.argv) > 1 else 8765


class SemCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    h = functools.partial(SemCache, directory=str(PASTA))
    print(f"Atlas em http://localhost:{PORTA}  (Ctrl+C para parar)")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORTA), h).serve_forever()
