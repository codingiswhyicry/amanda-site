// Refreshes data/music-playlist.json from the YouTube playlist linked in siteMetadata.musicPlaylistId.
// Runs before every dev/build. It never fails the build: if YouTube can't be read, the last saved list stays.
import { readFileSync, writeFileSync } from 'fs'
import siteMetadata from '../data/siteMetadata.js'

const FILE = new URL('../data/music-playlist.json', import.meta.url)

/** Accepts a bare playlist ID or any YouTube URL containing `list=`. */
function toPlaylistId(input = '') {
  return input.match(/[?&]list=([\w-]+)/)?.[1] ?? input.trim()
}

/** Walks the page's data for playlist rows, in order. YouTube serves one of two row formats. */
function findTracks(node, tracks = []) {
  if (!node || typeof node !== 'object') return tracks
  const { playlistVideoRenderer: row, lockupViewModel: lockup } = node
  if (row) {
    tracks.push({ id: row.videoId, title: row.title?.runs?.[0]?.text })
  } else if (lockup) {
    if (lockup.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO') {
      const title = lockup.metadata?.lockupMetadataViewModel?.title?.content
      tracks.push({ id: lockup.contentId, title })
    }
  } else {
    for (const child of Object.values(node)) findTracks(child, tracks)
  }
  return tracks
}

/** YouTube's page lists the first 100 songs of a playlist. */
async function fetchTracks(playlistId) {
  const res = await fetch(`https://www.youtube.com/playlist?list=${playlistId}&hl=en`, {
    headers: { 'Accept-Language': 'en', 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`YouTube answered ${res.status}`)
  const data = (await res.text()).match(/var ytInitialData = (\{.*?\});<\/script>/s)?.[1]
  if (!data) throw new Error('the playlist page had no song data')
  const tracks = findTracks(JSON.parse(data)).filter(
    ({ id, title }) => id && title && !/^\[(Private|Deleted) video\]$/.test(title)
  )
  if (!tracks.length) throw new Error('no songs found (is the playlist public or unlisted?)')
  return tracks
}

try {
  const playlistId = toPlaylistId(siteMetadata.musicPlaylistId)
  const tracks = playlistId ? await fetchTracks(playlistId) : []
  const json = JSON.stringify(tracks, null, 2) + '\n'
  let saved = ''
  try {
    saved = readFileSync(FILE, 'utf8')
  } catch {
    /* first run */
  }
  if (json !== saved) writeFileSync(FILE, json)
  console.log(
    `Music playlist: ${tracks.length} songs${json === saved ? ', no changes' : ', updated'}`
  )
} catch (e) {
  console.warn(`Music playlist: keeping the saved list (${e.message})`)
}
