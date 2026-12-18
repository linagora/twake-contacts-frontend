import path from 'path'
import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginStylus } from '@rsbuild/plugin-stylus'
import { pluginSvgr } from '@rsbuild/plugin-svgr'

import {
  isSentryConfigured,
  setupSentryPlugin
} from '../../common/sentryBuildUtils'

export default defineConfig({
  plugins: [pluginReact(), pluginStylus(), pluginSvgr()],
  html: {
    template: '../../public/index.html'
  },
  server: {
    port: 5000,
    historyApiFallback: true,
    publicDir: [{ name: '../../public' }],
    // The intents page, its own app (apps/intents, `npm run start:intents`),
    // on the origin of Contacts as nginx.conf serves it
    proxy: {
      '/intents': 'http://localhost:5002'
    }
  },
  source: {
    entry: {
      index: './src/index.tsx'
    }
  },
  output: {
    distPath: {
      root: 'dist'
    },
    minify: true,
    sourceMap: {
      js: isSentryConfigured() ? 'source-map' : false
    }
  },
  performance: {
    chunkSplit: {
      strategy: 'split-by-experience',
      forceSplitting: {
        mui: /node_modules\/(@mui|@emotion)/,
        sentry: /node_modules\/@sentry/
      }
    }
  },
  resolve: {
    aliasStrategy: 'prefer-alias',
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@common': path.resolve(__dirname, '../../common/src'),
      react: require.resolve('react'),
      'react-dom': require.resolve('react-dom')
    }
  },
  tools: {
    rspack(_, { appendPlugins }) {
      setupSentryPlugin(appendPlugins, 'dist')
    }
  }
})
