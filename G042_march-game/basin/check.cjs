// Run with node check.cjs. No packages required.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const rules = fs.readFileSync(__dirname + "/rules.js", "utf8");
vm.runInNewContext(
  rules +
    `
resetGame()
let pass={x:16,y:8}, ford={x:riverX(8),y:8}, east={x:40,y:8};
assert.equal(order(active,pass),false)
assert.equal(order(units[2],pass),true)
assert.equal(order(units[3],pass),false)
assert(order(units[2],east))
assert(units[2].route.some(p=>terrain(p)==='ford'))
changeWater(true)
assert(units[2].route.some(p=>terrain(p)==='bridge'))
assert(!units[2].route.some(p=>terrain(p)==='ford'))
changeWater(false)
assert(units[2].route.some(p=>terrain(p)==='ford'))
console.log('Routes and flooding passed')
for(let pass of ['road','pass'])for(let river of ['season','wet','dry'])for(let fort of ['stone','earth']){
 Object.assign(options,{pass,river,fort});resetGame()
 assert.equal(order(active,{x:16,y:8}),pass==='road')
 assert.equal(order(active,ford),river!=='wet')
 for(let [t,k,y] of waves)assert(path(routes({x:41,y,k}),base)?.length)
 let g=units[1];Object.assign(g,base);g.stance='repair';wall=140;tick(.1);assert.equal(stock,fort==='stone'?219:219.5)
}
console.log('12 configurations passed')
Object.assign(options,{pass:'pass',river:'season',fort:'earth'})
for(let defend of [false,true]){
 resetGame()
 if(defend)for(let u of units.slice(0,4))order(u,home(u))
 for(let j=0;j<3602&&!over;j++){
 if(defend&&j%600===0)units.slice(0,4).forEach(skill)
 tick(.05)
 }
 assert(over);assert.equal(wall>0,defend);console.log({defend,seconds,wall})
}
`,
  { assert, console, report() {}, endGame() {} },
);
