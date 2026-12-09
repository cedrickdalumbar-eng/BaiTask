import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
// Serve the application relative to this file, not the terminal working directory.
const root = path.dirname(fileURLToPath(import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
};
const port = Number(process.env.PORT || 5173);
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      const relative =
        decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
      const file = path.resolve(root, relative);
      // Restrict file access to index.html and the src directory under the project root.
      if (
        !file.startsWith(root + path.sep) ||
        !(relative === "index.html" || relative.startsWith("src/"))
      ) {
        res.writeHead(404);
        return res.end("Not found");
      }
      const content = await readFile(file);
      res.writeHead(200, {
        "Content-Type": types[path.extname(file)] || "application/octet-stream",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(content);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  })
  // Bind to the local machine only.
  .listen(port, "127.0.0.1", () =>
    console.log(`BaiTask is ready: http://localhost:${port}`),
  );
