/** @type {import("pliny/config").PlinyConfig } */
const siteMetadata = {
  title: 'amanda southworth',
  author: 'Amanda Southworth',
  headerTitle: 'amanda southworth | trying to build software that can save your life',
  description: 'Trying to build software that can save your life.',
  language: 'en-us',
  theme: 'dark', // system, dark or light
  siteUrl: 'https://www.codingiswhyicry.com',
  siteLogo: `${process.env.BASE_PATH || ''}/static/images/logo.png`,
  socialBanner: `${process.env.BASE_PATH || ''}/static/images/twitter-card.png`,
  email: 'amandaksouthworth@gmail.com',
  github: 'https://github.com/codingiswhyicry',
  youtube: 'https://www.youtube.com/@codingiswhyicryatnight',
  linkedin: 'https://www.linkedin.com/amandasouthworth',
  medium: 'https://medium.com/@codingiswhyicry',
  locale: 'en-US',
  // set to true if you want a navbar fixed to the top
  stickyNav: true,
  analytics: {
    googleAnalytics: {
      googleAnalyticsId: process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID || '', // e.g. G-XXXXXXX
    },
  },
  // YouTube playlist for the floating music player (bare ID or full playlist URL). Empty hides it.
  // Its songs are pulled into data/music-playlist.json on every dev/build by scripts/update-playlist.mjs.
  musicPlaylistId: 'https://youtube.com/playlist?list=PLRRWEpzSqApI&si=49qD48q35RiSIiyf',
  // Beehiiv subscribe form ID (Beehiiv > Grow > Subscribe Forms). Remove to hide the form.
  beehiivFormId: 'a5f5e37c-65a6-4969-9d49-273bf2e7d54a',
}

module.exports = siteMetadata
