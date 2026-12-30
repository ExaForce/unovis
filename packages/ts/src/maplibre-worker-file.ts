/** Returns the URL of the MapLibre worker file shipped with Unovis (`maplibre-gl-worker.js`, next to this module).
 * Pass it to `LeafletMap` as `maplibreWorkerUrl` when the CSP `worker-src` doesn't allow `blob:`.
 * Your bundler has to emit the file (Vite and webpack 5 do it for `new URL(..., import.meta.url)`) */
export function getMaplibreWorkerFileUrl (): string {
  // Has to stay a literal for bundlers to emit the file. Keep the name in sync with `vite-plugin-maplibre-worker-source.ts`
  return new URL('./maplibre-gl-worker.js', import.meta.url).href
}
