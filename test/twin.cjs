const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const vm=require('node:vm')
const letters=[],calls=[],pictures=[]
const noop=()=>{}
const ctx=new Proxy({
  fillText(t){letters.push(t)},
  measureText(t){return {width:t.length*12}},
  drawImage(p){pictures.push(p)},
  createLinearGradient(){return {addColorStop:noop}},
},{get:(obj,k)=>obj[k]??noop})
const canvas={getContext:()=>ctx}
const api=vm.createContext({kinView(k,opt){calls.push(opt);return k.name}})
for(const path of ['art.js','film.js'])vm.runInContext(readFileSync(join(__dirname,'../src',path),'utf8'),api)
const {snapshot,demo,gitTwin,drawTwinPortrait,traits,kinCode,decodeKin,drawFilm}=api
const reset=()=>{calls.length=pictures.length=letters.length=0}
const activity={handle:'TestUser',prs:2456,opened:0,issues:null,reviews:65}
const s=snapshot(demo(),-1,true,{activity,handle:activity.handle,prs:activity.prs})
const first=traits(s),second=gitTwin(s)
assert.equal(gitTwin({}),null)
assert.equal(gitTwin({gh:{prs:10}}),null)
assert.notEqual(second.name,first.name)
assert.deepEqual(gitTwin({...s,gh:{activity:{...activity,handle:'OtherUser'}}}),second)
for(let i=0;i<=100;i++){
  const k=gitTwin({...s,gh:{activity:{...activity,prs:i}}})
  assert.deepEqual(decodeKin(kinCode(k)),k)
}
for(const reveal of [true,false])for(const totals of [true,false]){
  reset()
  drawTwinPortrait(canvas,first,second,activity,s.range,reveal,totals)
  assert.equal(canvas.width,1080)
  assert.equal(canvas.height,1350)
  assert.deepEqual(pictures,[first.name,second.name])
  assert.ok(letters.includes(first.name+' + '+second.name))
  assert.ok(letters.includes(s.range.toUpperCase()))
  assert.equal(letters.includes('@TestUser'),reveal)
  for(const t of ['2,456','0','n/a','65','PRs reviewed*'])assert.equal(letters.includes(t),totals)
  assert.equal(letters.some(x=>/at any time/.test(x)),totals)
}
canvas.width=720;canvas.height=1280
for(const time of [0,2.5,6,9,12,-1,15.4,17.9]){
  reset()
  drawFilm(canvas,s,time)
  const duo=time<0||time>=14.5
  assert.deepEqual(pictures,duo?[first.name,second.name]:[first.name])
  if(time===12)assert.ok(letters.includes('PUBLIC PRS MERGED'))
  if(duo){
    assert.ok(letters.includes(first.name+' + '+second.name))
    assert.ok(letters.some(t=>t.includes('active days')))
    assert.ok(!letters.includes('@TestUser'))
    assert.ok(calls.every(t=>t.w===360&&t.h===360))
  }
}
reset()
drawFilm(canvas,{...s,gh:{...s.gh,identity:true,avatar:'Avatar'}})
assert.ok(letters.includes('@TestUser'))
assert.deepEqual(pictures,[first.name,second.name,'Avatar'])
reset()
drawFilm(canvas,{...s,gh:null})
assert.deepEqual(pictures,[first.name])
assert.ok(letters.includes('Meet '+first.name+'.'))
console.log('Duo character, portrait, privacy, film and solo paths passed.')
