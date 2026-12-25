"""Local-only preview. No logging of OAuth callback URLs."""
import os, webbrowser, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit
os.chdir(Path(__file__).resolve().parent/'app/src/main/assets')
names={'/'+p.name for p in Path.cwd().iterdir() if p.is_file()}|{'/'}
class Preview(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.ttf':'font/ttf'}
    def log_message(self,*args): pass
    def send_head(self):
        if self.headers.get('Host')!='127.0.0.1:8765' or urlsplit(self.path).path not in names:
            self.send_error(404)
            return
        return super().send_head()
    def end_headers(self):
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        super().end_headers()
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',8765),Preview) as server:
        url='http://127.0.0.1:8765/'
        print('RoomDial running at',url,'Keep this window open. Ctrl+C to stop.',flush=True)
        if not os.getenv('NO_BROWSER'):threading.Timer(.5,webbrowser.open,args=(url,)).start()
        try:server.serve_forever()
        except KeyboardInterrupt:pass
