# Local preview server that mimics Vercel's "cleanUrls": /photo serves photo.html.
# Run from the project folder: python3 .claude/serve.py [port]
import http.server
import os
import sys


class CleanUrlHandler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        if path != "/" and not os.path.splitext(path)[1]:
            html_file = self.translate_path(path.rstrip("/") + ".html")
            if os.path.isfile(html_file):
                query = self.path[len(path):]
                self.path = path.rstrip("/") + ".html" + query
        return super().send_head()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
http.server.ThreadingHTTPServer(("", port), CleanUrlHandler).serve_forever()
