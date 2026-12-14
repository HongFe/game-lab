const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8');
const art=['land','foot','horse','reference'].map(f=>'data:image/png;base64,'+fs.readFileSync(f+'.png').toString('base64'));
const js=read('game.js').replace("imgs.map(s=>load(s+'.png'))",()=>JSON.stringify(art)+'.map(load)');
fs.writeFileSync('../crossing.html',read('index.html').replace('<script src="game.js"></script>',()=>'<script>'+js+'</script>'))
