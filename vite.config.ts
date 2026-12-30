import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** Browsers show nothing before they reach the body, and the script is most of
 *  30 MB. Move it to the end, so the loading screen is there from the first second. */
const scriptLast = (): Plugin => ({
  name: 'script-last',
  enforce: 'post',
  // After the single-file plugin, which has put the script inline by then.
  generateBundle: { order: 'post', handler(_, bundle) {
    const page = bundle['index.html']
    if (page?.type !== 'asset') return
    const html = String(page.source), open = '<script type="module" crossorigin>', close = '</script>'
    const from = html.indexOf(open), to = html.indexOf(close, from), end = html.lastIndexOf('</body>')
    if (from < 0 || to < 0 || end < to) throw new Error('script-last: the page is not laid out as expected')
    const code = html.slice(from + open.length, to)
    const rest = html.slice(0, from) + html.slice(to + close.length, end)
    const mark = '%DOWNLOAD%'
    if (!rest.includes(mark)) throw new Error('script-last: nowhere to write the length')
    page.source = rest.replace(mark, String(code.length)) + `<script type="module" id="game">${code}</script>\n  ` + html.slice(end)
  } },
})

// One self-contained HTML file, so the build opens from disk like Bayon.html.
export default defineConfig({
  plugins: [viteSingleFile(), scriptLast()],
  build: { chunkSizeWarningLimit: 2000 },
})
