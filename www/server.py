import http.server
import socketserver
import os

PORT = 8095
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

if __name__ == '__main__':
    with ReusableTCPServer(("", PORT), Handler) as httpd:
        print(f"AuraCare running at http://localhost:{PORT}")
        httpd.serve_forever()
