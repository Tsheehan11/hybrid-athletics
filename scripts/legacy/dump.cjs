/* One-off: pulled the exercise library, guides and sport data out of the old single-file app (app.js at commit 71c73a6).
   Usage: node scripts/legacy/dump.cjs path/to/old/app.js scripts/legacy/legacy-data.json */
const fs=require('fs'),{JSDOM}=require('jsdom');
let src=fs.readFileSync(process.argv[2],'utf8');
const tail='render();\ninitStore();\ninitAI();\n})();';
if(!src.trimEnd().endsWith(tail))throw new Error('tail changed');
src=src.trimEnd().slice(0,-tail.length)+'window.__HA={rawLib:rawLib,GUIDE:GUIDE,guideFor:guideFor,SPORTS:SPORTS,SPORT_ORDER:SPORT_ORDER,SPORT_TPL:SPORT_TPL,START:START,LOAD:LOAD,GROUP:GROUP,KIND:KIND,GOALS:GOALS,EXP:EXP,SLVL:SLVL,SPORT_PRE:SPORT_PRE,PREV_WU:PREV_WU,ADDONS:ADDONS,ADD_ON:ADD_ON,GYM_SUGGEST:GYM_SUGGEST,LIB_V:LIB_V,defaultProgram:defaultProgram,buildProgram:buildProgram,SPORT_HINT:SPORT_HINT};})();';
const dom=new JSDOM('<div id="app"></div>',{runScripts:'outside-only',url:'https://x.test/'});
dom.window.eval(src);
const H=dom.window.__HA, out={};
for(const k of ['GUIDE','SPORTS','SPORT_ORDER','SPORT_TPL','START','LOAD','GROUP','KIND','GOALS','EXP','SLVL','SPORT_PRE','PREV_WU','ADD_ON','GYM_SUGGEST','LIB_V','SPORT_HINT'])out[k]=JSON.parse(JSON.stringify(H[k]));
out.lib=JSON.parse(JSON.stringify(H.rawLib()));
const addons={};for(const s of out.SPORT_ORDER){addons[s]=JSON.parse(JSON.stringify(H.ADDONS(s,false)||[]));}
out.ADDONS=addons;
// resolve guides through guideFor so bases are merged
const names=new Set(Object.keys(out.GUIDE));const guides={};for(const n of names){const g=H.guideFor(n);if(g)guides[n]=JSON.parse(JSON.stringify(g));}
out.guides=guides;
fs.writeFileSync(process.argv[3],JSON.stringify(out,null,1));
console.log(Object.keys(out.lib), out.lib.tpl.length, out.lib.gtpl.length, Object.keys(guides).length, JSON.stringify(addons.climb).slice(0,300));
