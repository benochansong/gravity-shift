import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'runtime-notices',
      generateBundle() {
        const source = ['three', 'cannon-es']
          .map((name) => {
            const dir = 'node_modules/' + name + '/'
            const { version } = JSON.parse(readFileSync(dir + 'package.json', 'utf8'))
            return name + ' ' + version + '\n\n' + readFileSync(dir + 'LICENSE', 'utf8')
          })
          .join('\n\n')
        this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_NOTICES.txt', source })
      },
    },
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'physics', test: /node_modules[\\/]cannon-es/ },
            { name: 'three-core', test: /three\.core\.js/, priority: 20 },
            { name: 'renderer', test: /node_modules[\\/]three/ },
          ],
        },
      },
    },
  },
})
