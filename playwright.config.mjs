import {defineConfig} from '@playwright/test'
const baseURL = process.env.TEST_URL || 'http://127.0.0.1:4187/jesko23-portfolio/'
export default defineConfig({
  testDir: './e2e',
  outputDir: './.qa/results',
  reporter: 'list',
  timeout: 60000,
  use: {
    baseURL,
    channel: process.platform === 'win32' ? 'chrome' : undefined,
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure'
  },
  webServer: process.env.TEST_URL ? undefined : {
    command: 'node scripts/preview.mjs',
    env: {PORT:'4187'},
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: [1440,820,390,320].map(width=>({
    name:'screen-'+width,
    use:{viewport:{width,height:930},isMobile:width<700,hasTouch:width<700}
  }))
})
