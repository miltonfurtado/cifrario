const T=require('./theory.js'),a=require('assert');
const eq=(x,y)=>a.deepStrictEqual(x,y);
eq(T.move('F#m7(b5)/C','G','Ab'),'Gm7(b5)/Db');eq(T.move('B7','Em','Fm'),'C7');eq(T.move('Bb7M','F','E'),'A7M');eq(T.move('G#°','A','Bb'),'A°');
eq(T.degree('Dm7','C'),'IIm7');eq(T.degree('Bb7','C'),'bVII7');eq(T.degree('D/F#','G'),'V/VII');
const s=x=>T.tones(x).sort((p,q)=>p-q).join();
for(const [k,v] of Object.entries({'':'0,4,7','m7':'0,3,7,10','7M':'0,4,7,11','maj7':'0,4,7,11','7+':'0,4,7,11','m7(b5)':'0,3,6,10','m7/5-':'0,3,6,10','7(b9)':'0,1,4,7,10','7(#5)':'0,4,8,10','7/9-':'0,1,4,7,10','6/9':'0,2,4,7,9','7(13)':'0,4,7,9,10','+':'0,4,8','5+':'0,4,8','sus4':'0,5,7','4':'0,5,7','m(7M)':'0,3,7,11','9':'0,2,4,7','add9':'0,2,4,7','7(b9/13)':'0,1,4,7,9,10','7M(#11)':'0,4,6,7,11','°':'0,3,6,9','m6':'0,3,7,9','sus2':'0,2,7','m7(11)':'0,3,5,7,10'}))eq([k,s(k)],[k,v]);
for(const x of ['Casa','Do','Ao','Eu','Amor','De','Bem','H7'])a(!T.chord(x),x);
let b=T.parse('[Intro] G  D/F#\n\nG       Em\nNão há, ó gente\n[C]Olá [Zz]x\n| G | % |\ne|---3---|');
eq(b.map(x=>x.k).join(),'sec,grid,blank,line,line,grid,tab');eq(b[3].p,[{c:'G',t:'Não há, '},{c:'Em',t:'ó gente'}]);eq(T.unknown(b),['Zz']);
eq(T.moveBody('G       Em\nLá\n[G]x [Zz]\n| G  | C |','G','Ab'),'Ab      Fm\nLá\n[Ab]x [Zz]\n| Ab | Db |');
eq(T.guess(T.parse('Dm7 G7 C7M A7(b9)\n\nDm7 G7 C7M')),'C');eq(T.guess(T.parse('Am Dm E7 Am')),'Am');eq(T.guess(T.parse('G C D7 G')),'G');
eq(T.field('E').join(' '),'E7M F#m7 G#m7 A7M B7 C#m7 D#m7(b5)');
const v=(i,...n)=>n.forEach(c=>console.log(i,c,T.voicings(c,i).slice(0,3).map(x=>x.f.map(f=>f<0?'x':f).join(' ')+(x.bar?'*':'')).join('  |  ')));
console.time('v');v('violao','C','D','E','F','G','A','B','Am','Em','Dm','Bm','B7','G7','C7M','Dm7','Am7','E7','D7(9)','Bm7(b5)','C#°','D/F#','C7(b9)','G7(13)','F#m7','Bb','Cm','G7(b9/13)','E7(#9)');v('cavaco','G','C','D7','Am','G7(b9/13)');v('ukulele','C','G','F','Am','C7(9)');console.timeEnd('v');
console.log('OK');
for(const [c,b,i] of [['C7M(9)','C','C7M'],['Dm7(b5)/Ab','D°','Dm7(b5)'],['G7(b9/13)','G','G7'],['D/F#','D','D'],['A7(4)','A','A7(4)'],['Am6','Am','Am6'],['E5','E5','E5'],['F#°','F#°','F#°'],['Cmaj7','C','Cmaj7'],['C4','C','C4'],['Gadd9','G','G'],['Cm(7M)','Cm','Cm(7M)'],['C+','C+','C+']]){eq(T.level(c,'bas'),b);eq(T.level(c,'int'),i);eq(T.level(c,'adv'),c)}
eq(T.respell('A#7','F'),'Bb7');eq(T.respell('G#m6','D#'.replace('D#','Eb')),'Abm6');eq(T.respell('C#°','C'),'C#°');eq(T.respell('D/F#','G'),'D/F#');
{const r=T.sheet({t:[0,1,2,3,4,5,6,7,8],c:[[0,'C'],[2,'G/B'],[4,'A#'],[7,'F']],m:4,p:0},'F');eq(r.body,'| C G/B | Bb / / F |');eq(r.times,[0,2,4,7]);}
{const r=T.sheet({t:[0,1,2,3,4,5,6],c:[[0,''],[2,'C']],m:4,p:2},'C');eq(r.body,'| C |');}
console.log('OK2');
{const an={t:Array.from({length:33},(_,i)=>i/2),c:[[0,'C'],[8,'G'],[12,'Am'],[16,'F'],[24,'C']],m:4,p:0,l:[[[2.1,2.5,'Todo'],[2.6,3.4,'vento'],[4,4.6,'tem'],[4.7,7,'caminho']],[[8,8.4,'todo'],[8.5,9.6,'canto']]]};const r=T.sheet(an,'C');console.log(r.body);console.log(r.times.join());const n=T.parse(r.body).flatMap(b=>b.k==='line'?b.p.map(p=>p.c):b.k==='grid'?b.t:[]).filter(c=>c&&T.chord(c)).length;eq(n,r.times.length);eq([...r.times].sort((a,b)=>a-b),r.times);}
{const L=require('./lyrics.js'),h=[[[1,1.3,'Que'],[1.4,2,'empresa'],[2,2.5,'vai']],[[5,5.4,'O'],[5.5,6,'do'],[6,7,'canto']]];const f=L.fit('Quem tem pressa vai perder\n\nTodo canto quer voltar',h,10);eq(f.map(l=>l[0][0]),[1,5]);a(f.flat().every((w,i,z)=>!i||w[0]>=z[i-1][0]-1e-6));}
console.log('OK3');
{ // nenhuma nota sai como E#, B#, Fb ou Cb, em nenhum tom, e transpor ida e volta não muda o som
const K=[...T.KEYS.maj,...T.KEYS.min],bad=/(^|\/)(E#|B#|Fb|Cb)/,R=['C','C#','Db','D','D#','Eb','E','F','F#','Gb','G','G#','Ab','A','A#','Bb','B'],pc=c=>T.note(T.chord(c).root).pc;
for(const k of K){for(const c of T.field(k))a(!bad.test(c),k+' '+c);for(const r of R){const x=T.respell(r+'7/'+r,k);a(!bad.test(x),x);eq(pc(x),pc(r));for(const z of K){const y=T.move(r+'m7/'+r,k,z);a(!bad.test(y),y);eq(((pc(y)-pc(r))%12+12)%12,((T.note(T.tonic(z)).pc-T.note(T.tonic(k)).pc)%12+12)%12);}}}
eq(T.move('E#°','F#','F#'),'F°');eq(T.move('C#7/E#','F#','F#'),'C#7/F');eq(T.move('F°','F#','G'),'F#°');eq(T.degree('F°','F#'),'VII°');eq(T.tidy('[E#°]Eu [B#]sei\nE#°   B#m\nEb C E\n| E# | C#/E# |'),'[F°]Eu [C]sei\nF°    Cm\nEb C E\n| F  | C#/F  |');}
{ // encaixe: letra certa nos instantes certos, refrão escrito uma vez e cantado duas
const L=require('./lyrics.js'),tk=['▁','a','b','c','d','e','o'],V=8,say=[[2,'aba'],[6,'cede'],[10,'aba'],[14,'boca']],T0=225,M=new Float32Array(T0*V).fill(-9);for(let t=0;t<T0;t++)M[t*V+7]=-.01;for(const[s,w]of say)['▁',...w].forEach((c,i)=>{const t=Math.round(s*12.5)+i*3;for(const u of[t,t+1]){M[u*V+7]=-6;M[u*V+tk.indexOf(c)]=-.05;}});const E={L:M,T:T0,V,tk};
const r=L.align(E,'Aba\ncede\nboca');eq(r.l.map(l=>l[0][2]),['Aba','cede','Aba','boca']);r.l.forEach((l,i)=>a(Math.abs(l[0][0]-say[i][0])<.1,l[0]));eq(r.more,1);a(r.q>.9);a(L.align(E,'dodo eco').q<.45);eq(L.lang('não sei o que você quer de mim'),'pt');eq(L.lang('I want to be with you'),'en');}
console.log('OK5');
{global.Lyrics=require('./lyrics.js');const F=require('./find.js');const l=F.lines('[ti:x]\n[00:01.00]Todo vento\n[00:03.50]\n[00:05.00][00:09.00]tem caminho',12);eq(l.map(x=>x[0][0]),[1,5,9]);a(l[0].at(-1)[1]<=3.5);
eq(F.clean('[Refrão]\nTodo canto (2x)\nEstrofe 1:\nquer voltar\n[00:01.2]mar'),'[Refrão]\nTodo canto\nEstrofe 1:\nquer voltar\nmar');
const r=F.rank([{trackName:'Outra',artistName:'Z',duration:90,plainLyrics:'palavras muito diferentes daqui para testar'},{trackName:'Maré Mansa',artistName:'Fulano',duration:61,plainLyrics:'todo vento tem caminho todo canto',syncedLyrics:'[00:01.00]todo'},{instrumental:true}],{title:'mare mansa',artist:'fulano'},60);eq(r.length,1);eq(r[0].title,'Maré Mansa');}
console.log('OK4');

{const L=require('./lyrics.js'),T=require('./theory.js');global.Lyrics=L;const F=require('./find.js');
// estrofes e rótulos sobrevivem; corrigir uma palavra não mexe nas outras
const old=L.fit('[Refrão]\nTodo vento tem caminho\nquer voltar\n\noutra estrofe aqui',[[[1,1.4,'Todo'],[1.5,2,'vento'],[2.1,2.5,'tem'],[2.6,3.4,'camin']],[[5,5.4,'quer'],[5.5,6.2,'votar']],[[9,9.4,'outra'],[9.5,10,'estrofe'],[10.1,10.6,'aqui']]],12);
eq(L.plain(old),'[Refrão]\nTodo vento tem caminho\nquer voltar\n\noutra estrofe aqui');const nw=L.fit(L.plain(old).replace('vento','barco lento'),old,12);eq(nw[1],old[1]);eq(nw[2],old[2]);eq(nw[0].at(-1).slice(0,3),old[0].at(-1).slice(0,3));a(nw[0][1][0]>=1.4&&nw[0][2][1]<=2.6,JSON.stringify(nw[0]));a(L.kept(L.plain(nw),old)>.6);
const sh=T.sheet({t:Array.from({length:25},(_,i)=>i/2),c:[[0,'C'],[10,'G']],m:4,p:0,l:old},'C').body;a(/\[Refrão\]\n/.test(sh),sh);a(/voltar[^\n]*\n\n/.test(sh),sh);
const P=F.pair('um dois tres\nquatro cinco\n\nseis sete','[00:01.00]um dois tres\n[00:04.00]quatro cinco\n[00:08.00]seis sete',12);eq(P.prior,[1,4,8]);a(/\n\n/.test(P.text));
eq(F.rank([{trackName:'Nada a Ver',artistName:'K',plainLyrics:'x'.repeat(40)}],{title:'v mare',artist:''},43).length,0);}
console.log('OK6');

{const L=require('./lyrics.js'),l=L.deal('[Verso]\num dois tres\nquatro cinco\n\nseis sete oito',2,40);eq(l.length,3);eq(l[0][0][3],'Verso');a(l[0][0][0]===2&&l[2].at(-1)[1]<=40);
eq(L.tapped(l,[5,9,20],40).map(x=>x[0][0]),[5,9,20]);eq(L.tapped(l,[5,null,20],40)[1][0][0],12.5);const k=L.tapped(l,[5,null,null],40);a(k[1][0][0]>5&&k[2][0][0]>k[1][0][0]&&k[2].at(-1)[1]<=40);}
// rede: transposições voltam ao tom original
var Y0=[-1,0,1];require('./analysis.js').neural(new Float32Array(11025*5).map((_,i)=>Math.sin(i/9)),async(X,[n])=>{const Y=new Float32Array(n*108*170);for(let k=0;k<n;k++){const d=Y0.shift();for(let t=0;t<108;t++)Y[(k*108+t)*170+(14*(5+d)+1)]=1;}return Y;},null,{keys:[-1,0,1],hop:108}).then(o=>{a(o[5*14+1]>.99);console.log('OK7')});
