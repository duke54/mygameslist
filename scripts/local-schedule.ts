import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

const MINUTE = 60_000;

/**
 * Cloudflare runs the hourly job of the published site, but nothing does so on a computer.
 * This asks the local copy to run it shortly after the start and then every hour.
 */
export function runHourly(server: Pick<Server, "address" | "once"> | null) {
  server?.once("listening", () => {
    const { port } = server.address() as AddressInfo;
    const run = () =>
      fetch(`http://localhost:${port}/cdn-cgi/local/scheduled`).catch((error: unknown) => console.warn("The hourly price check failed.", error));
    setTimeout(run, MINUTE).unref();
    setInterval(run, 60 * MINUTE).unref();
  });
}
