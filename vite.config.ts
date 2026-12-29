import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Connect, type Plugin } from "vite";
import { isPrivateTool } from "./scripts/local-only";

/**
 * Cloudflare's local tools under /cdn-cgi/ can read and change the local database without a sign-in.
 * When the site is opened to the home network, only the computer that runs it may use them.
 */
function keepToolsLocal(): Plugin {
  const guard: Connect.NextHandleFunction = (req, res, next) => {
    if (!isPrivateTool(req.url ?? "", req.socket.remoteAddress)) return next();
    res.statusCode = 403;
    res.end("Available only on the computer that runs the site.");
  };
  return {
    name: "keep-tools-local",
    enforce: "pre",
    configureServer: (server) => void server.middlewares.use(guard),
    configurePreviewServer: (server) => void server.middlewares.use(guard),
  };
}

export default defineConfig({
  plugins: [keepToolsLocal(), react(), tailwindcss(), cloudflare()],
});
