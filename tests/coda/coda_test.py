# Prova coda.html con un Firestore finto: python3 tests/coda/coda_test.py
import os,sys
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..')); OUT=sys.argv[1] if len(sys.argv)>1 else None
MOCK='''
window.W=[];window.L=[];const mk=(path,f)=>({where:(a,o,b)=>mk(path,[...f,[a,b]]),orderBy:()=>mk(path,f),
 doc:id=>({collection:c=>mk(path+'/'+id+'/'+c,[])}),add:()=>W.push('add'),
 onSnapshot:(o,cb)=>{const l={path,f,cb,on:true};L.push(l);setTimeout(()=>fire(l),10);return()=>{l.on=false}}});
window.DBD={events:[
 {id:'A',code:'AAA111',djUid:'mkLIvGmW6NZ2QZHHj0vIhDtddYk1',name:'Festa di prova',active:true,createdAt:'2',closesAt:{toDate:()=>new Date(Date.now()+36e5)}},
 {id:'S',code:'SSS111',djUid:'mkLIvGmW6NZ2QZHHj0vIhDtddYk1',name:'Scaduta',active:true,createdAt:'9',closesAt:{toDate:()=>new Date(Date.now()-36e5)}},
 {id:'X',code:'XXX111',djUid:'altro',name:'Altro DJ',active:true,createdAt:'9'}],
 'events/A/requests':[
 {id:'1',title:'<img src=x onerror=window.HACK=1>',artist:'Artista',guestName:'<b>Eva</b>',played:false,createdAt:'2026-12-17T20:10:00Z',thumb:'javascript:1'},
 {id:'2',title:'Canzone con un titolo molto lungo per controllare che vada a capo bene',artist:'Gruppo',guestName:'Marco',tip:5,played:false,createdAt:'2026-12-17T20:05:00Z'},
 {id:'3',title:'Suonata',artist:'Band',played:true,createdAt:'2026-12-17T20:00:00Z'},
 {id:'4',title:'KARAOKE',artist:'K',kind:'karaoke',played:false,createdAt:'2026-12-17T20:01:00Z'}],
 'events/S/requests':[]};
window.fire=l=>l.on&&l.cb({metadata:{fromCache:false},docs:(DBD[l.path]||[]).filter(d=>l.f.every(([a,b])=>d[a]===b)).map(d=>({id:d.id,data:()=>d}))});
window.fireAll=()=>[...L].forEach(fire);
window.firebase={initializeApp(){},firestore:()=>({collection:c=>mk(c,[])})};
'''
n=0
def ok(c,m):
    global n; n+=1; print('OK ' if c else 'KO ',m)
    if not c: sys.exit(1)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); 
    def apri(q='',vp=(1280,800)):
        g=b.new_page(viewport={'width':vp[0],'height':vp[1]}); g.errs=[]; g.on('pageerror',lambda e:g.errs.append(str(e)))
        def r(route):
            u=route.request.url
            if 'firebase-app' in u: route.fulfill(body=MOCK,content_type='text/javascript')
            elif 'gstatic' in u: route.fulfill(body='',content_type='text/javascript')
            elif 'coda.html' in u: route.fulfill(path=ROOT+'/coda.html',content_type='text/html')
            else: route.fulfill(status=404,body='')
        g.route('**/*',r); g.goto('https://prova.test/coda.html'+q); g.wait_for_timeout(300); return g
    g=apri()
    ok(g.inner_text('#nome')=='Festa di prova','link fisso: sceglie la serata live, non la scaduta o di altri DJ')
    ok(g.inner_text('#stato')=='In diretta','stato in diretta')
    ok(g.locator('#coda li').count()==2 and g.locator('#fatte li').count()==1,'coda 2, suonate 1, karaoke esclusa')
    ok(g.evaluate('window.HACK')is None and g.locator('#coda img, #coda .t b b').count()==0,'testi ospiti non eseguiti come codice')
    if OUT: g.screenshot(path=OUT+'/pc.png')
    g.evaluate("DBD['events/A/requests'].unshift({id:'5',title:'Appena arrivata',artist:'Z',played:false,createdAt:new Date().toISOString()});fireAll()")
    ok(g.locator('#coda li').first.inner_text().startswith('🎵\nAppena') and g.locator('li.nuova').count()==1,'nuova richiesta compare da sola ed evidenziata')
    g.evaluate("DBD['events/A/requests'][0].played=true;fireAll()")
    ok(g.locator('#fatte li').count()==2,'segnata dall\'app: passa tra le suonate')
    g.evaluate("DBD.events[0].active=false;fireAll()")
    ok('Nessuna serata live' in g.inner_text('#msg') and g.locator('li').count()==0,'serata chiusa: elenco vuoto e messaggio')
    g.evaluate("DBD.events.push({id:'N',code:'N',djUid:'mkLIvGmW6NZ2QZHHj0vIhDtddYk1',name:'Serata nuova',active:true});fireAll()"); g.wait_for_timeout(100)
    ok(g.inner_text('#nome')=='Serata nuova' and 'Ancora nessuna' in g.inner_text('#msg'),'serata successiva: si aggancia con lo stesso link')
    ok(g.evaluate('W.length')==0 and not g.errs,'nessuna scrittura, nessun errore')
    g=apri('?e=sss111'); ok(g.inner_text('#nome')=='Scaduta' and g.inner_text('#stato')=='Serata chiusa','link con codice: anche serata chiusa')
    g=apri('?e=ZZZ'); ok('Nessuna serata con il codice ZZZ' in g.inner_text('#msg'),'codice sbagliato')
    g=apri('',(375,740)); ok(g.evaluate('document.documentElement.scrollWidth')<=375,'telefono: niente scorrimento laterale')
    if OUT: g.screenshot(path=OUT+'/tel.png')
    b.close()
print(n,'prove superate')
