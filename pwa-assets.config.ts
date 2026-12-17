// Settings for `npm run icons` (@vite-pwa/assets-generator).
// The built-in "minimal-2023" preset pads the Apple and maskable icons with a
// white border. We keep its sizes but fill with the app's dark background instead.
import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Same colour as the icon's own background in public/icon.svg (and --bg in app.css).
const iconBackground = '#0f172a'

export default defineConfig({
  preset: {
    ...minimal2023Preset, // "..." copies the preset's fields; the ones below override it
    apple: {
      sizes: [180],
      // iOS rounds the corners itself, so the icon should fill the whole square.
      padding: 0,
      resizeOptions: { background: iconBackground, fit: 'contain' },
    },
    maskable: {
      sizes: [512],
      // Android may crop maskable icons to a circle; a little padding keeps the
      // two station dots inside the "safe zone".
      padding: 0.1,
      resizeOptions: { background: iconBackground, fit: 'contain' },
    },
  },
  images: ['public/icon.svg'],
})
