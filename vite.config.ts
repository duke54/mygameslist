import type { Server as HttpServer } from "node:http";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Connect, type Plugin } from "vite";
import { isPrivateTool } from "./scripts/local-only.ts";
import { designOf, isTestSite } from "./src/client/site.ts";
import { runHourly } from "./scripts/local-schedule.ts";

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

/** Checks alerts and prices every hour while the site runs on a computer. */
function hourlyJob(): Plugin {
  return {
    name: "hourly-job",
    configureServer: (server) => runHourly(server.httpServer as HttpServer | null),
    configurePreviewServer: (server) => runHourly(server.httpServer as HttpServer),
  };
}

/** Asks search engines to leave a test site out. */
function hideTestSite(mode: string): Plugin {
  return {
    name: "hide-test-site",
    transformIndexHtml: () => (isTestSite(mode) ? [{ tag: "meta", attrs: { name: "robots", content: "noindex, nofollow" } }] : []),
  };
}

/** Names the design of this site for its style sheet, before anything is drawn. */
function nameDesign(mode: string): Plugin {
  return {
    name: "name-design",
    transformIndexHtml: (html) => html.replace("<html ", `<html data-design="${designOf(mode)}" `),
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [keepToolsLocal(), hourlyJob(), hideTestSite(mode), nameDesign(mode), react(), tailwindcss(), cloudflare()],
}));
