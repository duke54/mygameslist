import { expect, test } from "vitest";
import { isPrivateTool } from "../../scripts/local-only";

test("local tools are refused to other devices", () => {
  for (const url of ["/cdn-cgi/local/explorer/api", "/cdn-cgi", "//cdn-cgi/local", "/%63dn-cgi/local", "/CDN-CGI/x", "/a/../cdn-cgi/local", "/%"]) {
    expect(isPrivateTool(url, "192.168.1.20"), url).toBe(true);
    expect(isPrivateTool(url, undefined), url).toBe(true);
  }
});

test("the computer itself and normal pages are not affected", () => {
  for (const address of ["127.0.0.1", "::1", "::ffff:127.0.0.1"]) expect(isPrivateTool("/cdn-cgi/local", address)).toBe(false);
  for (const url of ["/", "/api/me", "/groups/1?x=/cdn-cgi/"]) expect(isPrivateTool(url, "192.168.1.20")).toBe(false);
});
