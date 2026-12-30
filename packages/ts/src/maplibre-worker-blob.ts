let maplibreWorkerBlobUrl: Promise<string>

async function createMaplibreWorkerBlobUrl (): Promise<string> {
  const [{ default: workerSource, version: workerVersion }, { getVersion }] = await Promise.all([
    import('virtual:maplibre-worker-source'),
    import('maplibre-gl'),
  ])
  // The worker is bundled when Unovis is built, while the main-thread maplibre-gl is resolved in the consumer's
  //   install. Their internal message protocol isn't guaranteed to be stable across versions, so make a skew visible
  if (getVersion() !== workerVersion) {
    console.warn(`Unovis | LeafletMap: maplibre-gl ${getVersion()} is loaded, but the bundled MapLibre worker was built from ${workerVersion}. ` +
      'If tiles don\'t render, align the versions or provide a matching worker with `setWorkerUrl()` before the map is initialized')
  }
  return URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }))
}

/** Resolves to a Blob URL of the MapLibre worker bundled with Unovis, loading the worker source as a lazy chunk on the first call.
 * Pass it to `LeafletMap` as `maplibreWorkerUrl`. Requires `blob:` in the CSP `worker-src` */
export function getMaplibreWorkerBlobUrl (): Promise<string> {
  // maplibre-gl reads the worker URL every time it (re)creates its worker pool, so the Blob URL is created once and never revoked
  maplibreWorkerBlobUrl ??= createMaplibreWorkerBlobUrl()
  return maplibreWorkerBlobUrl
}
