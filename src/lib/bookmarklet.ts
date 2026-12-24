import { MAX_INCOMING } from './incoming.ts';

/**
 * El código del botón «Enviar a Renuevo Music». Corre en la página que abrió la persona, cuando lo toca: lee lo que se ve y
 * abre `/recibir` con eso después del `#`, que no viaja a ningún servidor. No hace pedidos ni recorre otras páginas.
 */
export function bookmarkletCode(origin: string): string {
  if (!/^https?:$/.test(new URL(origin).protocol)) throw new Error('El origen tiene que ser una página web.');
  // Del cifrado se usa textContent: Cifra Club no dibuja lo que está fuera de pantalla y innerText lo devuelve cortado.
  // Va como texto, y no como una función convertida, para que la compilación no lo cambie.
  const code = `(()=>{
const chart=Array.from(document.querySelectorAll('pre'),(p)=>p.textContent).reduce((a,b)=>b.length>a.length?b:a,'');
if(!chart.trim()){alert('No encontramos acordes en esta página. Abrí la canción y probá de nuevo.');return}
const lines=document.body.innerText.replace(/((?:tom|tono)\\s*:)\\s*\\n\\s*/gi,'$1 ').split('\\n').map((l)=>l.trim());
const data=[...new Set(lines)].filter((l)=>l.length<60&&/^\\(?(?:(?:tom|tono)\\s*:\\s*\\S|capo\\D*\\d)/i.test(l)&&!chart.includes(l));
const text=[...data,chart].join('\\n').slice(0,${MAX_INCOMING + 1});
const url=${JSON.stringify(`${new URL(origin).origin}/recibir#`)}+new URLSearchParams({texto:text,url:location.href,titulo:document.title});
if(!open(url))location.href=url;
})()`;
  return `javascript:${encodeURIComponent(code.replaceAll('\n', ''))}`;
}
