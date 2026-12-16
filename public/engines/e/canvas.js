function R(f,c){return new Promise((s,t)=>{let r=URL.createObjectURL(new Blob([f],{type:c})),i=new Image;i.onload=()=>{s({img:i,done:()=>URL.revokeObjectURL(r)})},i.onerror=()=>{URL.revokeObjectURL(r),t(new Error("This browser could not read the picture. The file may be damaged."))},i.src=r})}var j={png:"image/png",jpg:"image/jpeg",webp:"image/webp",gif:"image/gif",bmp:"image/bmp",ico:"image/x-icon",avif:"image/avif",svg:"image/svg+xml"},U=async(f,c,s)=>{let t=await new Promise(r=>f.toBlob(r,c,s));if(!t)throw new Error("The picture is too large for this browser to encode.");return new Uint8Array(await t.arrayBuffer())};function E(f,c,s){let t=f.getImageData(0,0,c,s).data,r=c*3+3&-4,i=new Uint8Array(54+r*s),o=new DataView(i.buffer);i[0]=66,i[1]=77,o.setUint32(2,i.length,!0),o.setUint32(10,54,!0),o.setUint32(14,40,!0),o.setInt32(18,c,!0),o.setInt32(22,s,!0),o.setUint16(26,1,!0),o.setUint16(28,24,!0),o.setUint32(34,r*s,!0),o.setInt32(38,2835,!0),o.setInt32(42,2835,!0);for(let m=0;m<s;m++){let e=54+(s-1-m)*r,n=m*c*4;for(let l=0;l<c;l++,n+=4)i[e++]=t[n+2],i[e++]=t[n+1],i[e++]=t[n]}return i}function M(f){let c=6+16*f.length,s=c;for(let o of f)s+=o.bytes.length;let t=new Uint8Array(s),r=new DataView(t.buffer);r.setUint16(2,1,!0),r.setUint16(4,f.length,!0);let i=c;return f.forEach((o,m)=>{let e=6+m*16;t[e]=o.s>=256?0:o.s,t[e+1]=o.s>=256?0:o.s,r.setUint16(e+4,1,!0),r.setUint16(e+6,32,!0),r.setUint32(e+8,o.bytes.length,!0),r.setUint32(e+12,i,!0),t.set(o.bytes,i),i+=o.bytes.length}),t}function $(f,c,s){let t=+(c*.75).toFixed(2),r=+(s*.75).toFixed(2),i=new TextEncoder,o=[],m=[],e=0,n=g=>{let a=typeof g=="string"?i.encode(g):g;o.push(a),e+=a.length},l=(g,a)=>{m[g]=e,n(`${g} 0 obj
${a}
endobj
`)};n(`%PDF-1.4
%\xE2\xE3\xCF\xD3
`.replace(/[\xE2\xE3\xCF\xD3]/g,"a")),l(1,"<< /Type /Catalog /Pages 2 0 R >>"),l(2,"<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),l(3,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${t} ${r}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`),m[4]=e,n(`4 0 obj
<< /Type /XObject /Subtype /Image /Width ${c} /Height ${s} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${f.length} >>
stream
`),n(f),n(`
endstream
endobj
`);let b=`q ${t} 0 0 ${r} 0 0 cm /Im0 Do Q`;l(5,`<< /Length ${b.length} >>
stream
${b}
endstream`);let w=e;n(`xref
0 6
0000000000 65535 f 
`);for(let g=1;g<=5;g++)n(String(m[g]).padStart(10,"0")+` 00000 n 
`);n(`trailer
<< /Size 6 /Root 1 0 R >>
startxref
${w}
%%EOF
`);let p=new Uint8Array(e),u=0;for(let g of o)p.set(g,u),u+=g.length;return p}async function T(f,c){let{input:s,to:t,options:r}=f;c.progress(.1,"Reading picture");let i=s.bytes;if(s.format==="svg"){let e=new TextDecoder().decode(i);if(!/<svg[^>]*\swidth=/.test(e)||!/<svg[^>]*\sheight=/.test(e)){let n=e.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/),l=n?+n[1]:1024,b=n?+n[2]:1024,w=Math.max(1,Math.min(4,1600/Math.max(l,b)));e=e.replace(/<svg\b([^>]*)>/,(p,u)=>`<svg${u.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/g,"")} width="${Math.round(l*w)}" height="${Math.round(b*w)}">`),i=new TextEncoder().encode(e)}}let{img:o,done:m}=await R(i,j[s.format]||"");try{let e=o.naturalWidth||1024,n=o.naturalHeight||1024;if(r.maxSide&&r.maxSide!=="orig"){let a=Math.min(1,+r.maxSide/Math.max(e,n));e=Math.max(1,Math.round(e*a)),n=Math.max(1,Math.round(n*a))}if(e*n>268e6)throw new Error('This picture is too large to convert here. Pick a smaller "Longest side".');let l=(a,h,d)=>{let x=document.createElement("canvas");x.width=a,x.height=h;let y=x.getContext("2d");return d&&(y.fillStyle=d,y.fillRect(0,0,a,h)),y.imageSmoothingQuality="high",{c:x,g:y}},w=t==="jpg"||t==="bmp"||t==="pdf"?r.background==="black"?"#000":"#fff":null,p=(r.quality||90)/100;c.progress(.5,"Encoding");let u;if(t==="ico"){let a=[16,32,48,256].filter(d=>d<=256),h=[];for(let d of a){let{c:x,g:y}=l(d,d),v=Math.min(d/e,d/n);y.drawImage(o,(d-e*v)/2,(d-n*v)/2,e*v,n*v),h.push({s:d,bytes:await U(x,"image/png")})}u=M(h)}else{let{c:a,g:h}=l(e,n,w);if(h.drawImage(o,0,0,e,n),t==="png")u=await U(a,"image/png");else if(t==="jpg")u=await U(a,"image/jpeg",p);else if(t==="webp")u=await U(a,"image/webp",p);else if(t==="bmp")u=E(h,e,n);else if(t==="pdf")u=$(await U(a,"image/jpeg",p),e,n);else throw new Error("Unsupported target "+t)}let g=[];return(s.format==="gif"||s.format==="webp"||s.format==="avif")&&g.push("Animated pictures keep only their first frame on this route."),t==="ico"&&g.push("The icon holds 16, 32, 48 and 256 pixel sizes."),{files:[{bytes:u,format:t}],notes:s.format==="gif"?g.slice(0,1):g.filter(a=>a.startsWith("The icon"))}}finally{m()}}export{T as convert};
