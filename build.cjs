const fs=require('node:fs'); const path=require('node:path'); const root=__dirname;
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
fs.mkdirSync(path.join(root,'dist'),{recursive:true});
fs.writeFileSync(path.join(root,'dist/backend.js'),read('src/blocks.js')+'\n'+read('src/analysis.js')+'\n'+read('src/resolution.js')+'\n'+read('src/cleanup.js')+'\n'+read('src/backend.js'));
fs.writeFileSync(path.join(root,'dist/frontend.js'),read('src/resolution-card.js')+'\n'+read('src/analysis-ui.js')+'\n'+read('src/frontend.js'));
