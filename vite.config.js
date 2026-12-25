import { statSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './', // relative paths, so the build works at a domain root or in a sub-folder
  define: { __MODEL_BYTES__: statSync(new URL('./public/model/vespera.bin', import.meta.url)).size }, // for the loading counter
})
