import path from 'path'
import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginStylus } from '@rsbuild/plugin-stylus'
import { pluginSvgr } from '@rsbuild/plugin-svgr'

import {
  isSentryConfigured,
  setupSentryPlugin
} from '../../common/sentryBuildUtils'

// The intents page (apps/intents): its own bundle, copied under /intents of
// the image of Contacts (apps/private/Dockerfile), so that the page another
// app frames never loads Contacts, nor Contacts the intents page.
export default defineConfig({
  plugins: [pluginReact(), pluginStylus(), pluginSvgr()],
  html: {
    template: './index.html'
  },
  server: {
    port: 5002,
    // As nginx.conf: /intents and every path under it is the page. The dev
    // server serves the runtime files of Contacts (public/), which the build
    // leaves to Contacts.
    historyApiFallback: {
      rewrites: [{ from: /^\/intents(\/|$)/i, to: '/index.html' }]
    },
    publicDir: [{ name: '../../public', copyOnBuild: false }]
  },
  dev: {
    assetPrefix: '/intents/'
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
    // Copied under /intents/ of the image: its assets are at /intents/static/
    assetPrefix: '/intents/',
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
      '@common': path.resolve(__dirname, '../../common/src'),
      '@private': path.resolve(__dirname, '../private/src'),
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
