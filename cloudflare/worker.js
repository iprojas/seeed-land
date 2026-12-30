// Worker assets serve the application and manifest. Only immutable video keys reach R2.
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!/^\/GEN\/Videos\/[a-f0-9]{64}\/sequence-[a-z0-9-]+\.mp4$/.test(pathname)) {
      return new Response(null, { status: 404 });
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const key = pathname.slice(1);
    const head = request.method === 'HEAD';
    const range = !head && request.headers.get('range');
    const partial = range && /^bytes=(?:\d+-\d*|-\d+)$/.test(range);
    let file;
    try {
      file = head ? await env.MEDIA.head(key) :
        await env.MEDIA.get(key, partial ? { range: request.headers } : {});
    } catch (error) {
      if (!partial || !/10039|range.*satisf/i.test(String(error))) throw error;
      const info = await env.MEDIA.head(key);
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + info.size } });
    }
    if (!file) return new Response(null, { status: 404 });
    const headers = new Headers({
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Content-Length': String(file.size),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'ETag': file.httpEtag,
    });
    if (partial && file.range) {
      const { offset, length } = file.range;
      headers.set('Content-Length', String(length));
      headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${file.size}`);
      return new Response(file.body, { status: 206, headers });
    }
    return new Response(head ? null : file.body, { headers });
  },
};
