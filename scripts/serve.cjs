const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png'};
const server = http.createServer((req,res) => {
  let relative;
  try { relative = decodeURIComponent(new URL(req.url,'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  let file = path.resolve(root, '.' + relative);
  const allowed = ['index.html','TLC.html','STIR.html'];
  const key = path.relative(root,file).split(path.sep).join('/');
  if(key === '') file = path.join(root,'index.html');
  else if(!allowed.includes(key) && !/^(shared|pages)\//.test(key)) {res.writeHead(404).end();return;}
  if(!file.startsWith(root + path.sep)) {res.writeHead(403).end();return;}
  fs.readFile(file,(error,data) => {
    if(error){res.writeHead(404).end();return;}
    res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  });
});
const port = Number(process.env.PORT || 8765);
server.on('error',error => {console.error(error.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log(`SelfWeb: http://127.0.0.1:${port}`));
