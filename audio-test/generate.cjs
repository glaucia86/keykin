const fs=require('node:fs'),path=require('node:path')
const kin=new Function(fs.readFileSync(path.join(__dirname,'../src/score.js'),'utf8')+';return kinScore')()
const rate=48000
const start=performance.now(),pcm=kin(rate),cost=performance.now()-start
if (pcm.length!==18*rate||!pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<.9)) throw Error('PCM validation failed')
const copy=kin(),n=pcm.length
if(!pcm.every((v,i)=>v===copy[i]))throw Error('Seed failed')
const buf=Buffer.alloc(44+2*n)
buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8)
buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22)
buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*2,28);buf.writeUInt16LE(2,32)
buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(2*n,40)
for(let i=0;i<n;i++)buf.writeInt16LE(Math.round(32767*pcm[i]),44+2*i)
fs.writeFileSync(path.join(__dirname,'../score.wav'),buf)
console.log('Generated and verified',n,'samples in',cost.toFixed(2),'ms')
