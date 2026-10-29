const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
for(const folder of ['shared','pages','scripts']) for(const file of walk(path.join(root,folder))) {
  if(/\.(js|cjs)$/.test(file)) new vm.Script(fs.readFileSync(file,'utf8'),{filename:file});
}
for(const file of ['index.html','TLC.html','STIR.html']) {
  const html = fs.readFileSync(path.join(root,file),'utf8');
  for(const [,url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if(/^(#|data:|https?:)/.test(url))continue;
    if(!fs.existsSync(path.resolve(root,path.dirname(file),url)))throw Error(`${file}: missing ${url}`);
  }
}
const context={window:{}};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'shared/projects.js'),'utf8'),context);
for(const project of context.window.SELFWEB_PROJECTS)if(!fs.existsSync(path.join(root,project.url)))throw Error(`Missing project: ${project.id}`);
console.log('OK: JavaScript syntax, page references, project entries');
