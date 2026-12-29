import {inspect} from './continuity.mjs'
import {join,resolve} from 'node:path'
import {writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const dest='verification/subtitles/'
const tools=resolve('resources/ffmpeg/win32-x64'), run=(exe,args)=>execFileSync(join(tools,exe+'.exe'),['-v','error',...args],{windowsHide:true,maxBuffer:60*1024*1024})
const data=[]
for(const [key,total] of [['DEMO',1800],['SHORTS',1800],['LONGFORM',36000],['STRESS_TEST',60000]]){
 const n='BARA_SUBTITLE_'+key,root=join('test-output',n),dir=join(root,'Exports'),movie=join(dir,n+'.mp4')
 const report=JSON.parse(readFileSync(join(root,'Reports/Render_Report.json'),'utf8'))
 const files=readdirSync(dir).filter(v=>v.endsWith('.mp4')).map(file=>({file,...JSON.parse(run('ffprobe',['-show_entries','stream=codec_name,width,height,avg_frame_rate,nb_frames,duration:stream_tags=language','-of','json',join(dir,file)]))}))
 assert.equal(+files.find(v=>v.file===n+'.mp4').streams[0].nb_frames,total)
 console.log(key,report.elapsedMs,report.bytes)
 if(key==='DEMO'){
 assert.equal(files.find(v=>v.file.includes('embedded')).streams.filter(v=>v.codec_name==='mov_text').length,2)
 const result=inspect(n,total,true)
 assert(result.lags.every(v=>Math.abs(v.offset)<5));writeFileSync(dest+'sync.json',JSON.stringify(result,null,2))
 }
 const buf=run('ffmpeg',['-i',movie,'-an','-vf','scale=32:18:flags=area','-pix_fmt','gray','-f','rawvideo','pipe:1'])
 assert.equal(buf.length/576,total)
 let black=0
 for(let i=0;i<buf.length;i+=576)if(buf.subarray(i,i+576).every(x=>x<9))black++
 const select=key==='DEMO'||key==='SHORTS'?"eq(mod(n,150),75)":key==='LONGFORM'?"eq(mod(n,3000),60)":"eq(mod(n,4992),56)"
 const layout=key==='SHORTS'?'6x2':'3x4'
 run('ffmpeg',['-y','-i',movie,'-vf',"select='"+select+"',scale="+(key==='SHORTS'?'252:448':'480:270')+",tile="+layout+':padding=3','-frames:v','1',dest+key.toLowerCase()+'.png'])
 data.push({key,total,black,files,elapsedMs:report.elapsedMs,bytes:report.bytes})
 writeFileSync(dest+'streams.json',JSON.stringify(data,null,2))
}
