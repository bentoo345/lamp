// YouTube: paste a link (no key needed) or search with the owner's own free YouTube Data API key.
// Videos are only linked and played in YouTube's embedded player; nothing is downloaded.
const videoId = s => { s = String(s || '').trim(); const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/.exec(s); return m ? m[1] : null; };

async function title(id) {   // also tells us whether the video can be embedded at all
  const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
  if (!r.ok) throw new Error('This video is private, removed or does not allow playing outside YouTube.');
  return (await r.json()).title || 'YouTube video';
}

async function search(q, key) {
  const u = 'https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '8', q, key });
  const r = await fetch(u), j = await r.json();
  if (!r.ok) throw new Error('YouTube search failed: ' + ((j.error && j.error.message) || r.status).toString().replace(/<[^>]*>/g, ''));
  return (j.items || []).map(i => ({ id: i.id.videoId, title: i.snippet.title, channel: i.snippet.channelTitle }));   // titles arrive HTML-escaped
}
module.exports = { videoId, title, search };
