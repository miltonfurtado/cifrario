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
{global.Lyrics=require('./lyrics.js');const F=require('./find.js');const l=F.lines('[ti:x]\n[00:01.00]Todo vento\n[00:03.50]\n[00:05.00][00:09.00]tem caminho',12);eq(l.map(x=>x[0][0]),[1,5,9]);a(l[0].at(-1)[1]<=3.5);
eq(F.clean('[Refrão]\nTodo canto (2x)\nEstrofe 1:\nquer voltar\n[00:01.2]mar'),'Todo canto\nquer voltar\nmar');
const r=F.rank([{trackName:'Outra',artistName:'Z',duration:90,plainLyrics:'palavras muito diferentes daqui para testar'},{trackName:'Maré Mansa',artistName:'Fulano',duration:61,plainLyrics:'todo vento tem caminho todo canto',syncedLyrics:'[00:01.00]todo'},{instrumental:true}],{title:'mare mansa',artist:'fulano'},60);eq(r.length,2);eq(r[0].title,'Maré Mansa');}
console.log('OK4');
