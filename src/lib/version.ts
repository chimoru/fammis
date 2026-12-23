/**
 * The running app version, e.g. "v27": the run number of the Pages deploy, so it goes up
 * by one with every release. "dev" when the app is built anywhere else.
 */
const build = import.meta.env.VITE_APP_VERSION
export const appVersion = build ? `v${build}` : 'dev'
