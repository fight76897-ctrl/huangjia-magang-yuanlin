import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import {assertOutputDirectory,compressModels,licenseNotices,validateOfflineHtml} from './offline-game.mjs'
import {checkBudgets} from '../../scripts/build-audio.mjs'
import {readFileSync,statSync} from 'node:fs'

export default defineConfig({
  build:{outDir:'dist',copyPublicDir:false},
  plugins:[viteSingleFile(),{
    name:'offline-game',apply:'build',enforce:'post',
    configResolved(){assertOutputDirectory('dist')},
    transformIndexHtml(html){return html.replace('</body>',()=>`<!--\n${licenseNotices()}\n-->\n</body>`)},
    // Run after viteSingleFile has inlined the JS and CSS, before writing files.
    generateBundle:{order:'post',handler(_,bundle){
      const page=bundle['index.html']
      if(page?.type!=='asset'||Object.keys(bundle).length!==1){
        throw Error(`Expected only index.html, got ${Object.keys(bundle).join(', ')}`)
      }
      page.source=compressModels(page.source)
      const bytes=Buffer.from(page.source)
      const sounds=['audio','special'].flatMap(name=>{
        const m=JSON.parse(readFileSync(`src/presentation/audio/${name}.json`,'utf8'))
        return [...m.tracks,...m.sfx]
      })
      checkBudgets(sounds.reduce((n,t)=>n+statSync(`src/presentation/audio/${t.file}`).size,0),bytes.length)
      validateOfflineHtml(bytes)
    }}
  }]
})
