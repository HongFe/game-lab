// Build the optional single-file version. The source runs directly without this step.
const fs=require("node:fs");
const read=file=>fs.readFileSync(__dirname+"/"+file,"utf8");
const output=read("index.html").replace(/<script src="(\w+\.js)"><\/script>/g,(_,file)=>"<script>\n"+read(file)+"\n</script>");
if(output.includes("<script src="))throw Error("External script left in bundle");
fs.writeFileSync(__dirname+"/../basin.html",output);
