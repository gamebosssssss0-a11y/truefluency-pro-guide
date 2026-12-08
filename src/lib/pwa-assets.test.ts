import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { getManifest } from "workbox-build";
import { ANDROID_LAUNCH_COLOR, APP_LOGO_URL, OFFLINE_BRAND_ASSETS } from "./pwa-assets";

describe("installed app launch assets", () => {
  it("keeps the Android launch canvas black without changing the app identity or entry URL", async () => {
    const manifest = JSON.parse(await readFile("public/manifest.json", "utf8"));
    expect(ANDROID_LAUNCH_COLOR).toBe("#000000");
    expect(manifest.background_color).toBe(ANDROID_LAUNCH_COLOR);
    expect(manifest.theme_color).toBe(ANDROID_LAUNCH_COLOR);
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
  });

  it("includes the actual logo and every installation icon in Workbox's revisioned offline manifest", async () => {
    const { manifestEntries, warnings } = await getManifest({
      globDirectory: "public", globPatterns: OFFLINE_BRAND_ASSETS,
    });
    expect(warnings).toEqual([]);
    expect(manifestEntries.map(entry => entry.url).sort()).toEqual([...OFFLINE_BRAND_ASSETS].sort());
    const logo = manifestEntries.find(entry => entry.url === APP_LOGO_URL.slice(1));
    expect(logo?.url).toBe("truefluency-mark.jpg");
    expect(logo?.revision).toMatch(/^[a-f0-9]{32}$/);
    for (const entry of manifestEntries) expect(entry.revision).toMatch(/^[a-f0-9]{32}$/);
  });
});