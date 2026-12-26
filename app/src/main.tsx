import {createRoot} from 'react-dom/client';
import {useSyncExternalStore} from 'react';
import {AppShell} from './components/AppShell';
import './styles.css';
import Berichte from './routes/berichte';
import Index from './routes/index';
import Market from './routes/market';
import Research from './routes/research';
import Sensitivitaet from './routes/sensitivitaet';
import Szenarien from './routes/szenarien';
const pages = {
  '/berichte': Berichte,
  '/': Index,
  '/market': Market,
  '/research': Research,
  '/sensitivitaet': Sensitivitaet,
  '/szenarien': Szenarien,
};
function subscribe(fn:()=>void){
 window.addEventListener('hashchange',fn);
 return ()=>window.removeEventListener('hashchange',fn);
}
function App(){
 const hash=useSyncExternalStore(subscribe,()=>location.hash);
 const path='/'+hash.replace(/^#\/?/,'').replace(/\/+$/,'');
 const Page=pages[path as keyof typeof pages] || Index;
 return <AppShell pathname={path}><Page/></AppShell>
}
createRoot(document.getElementById('root')!).render(<App/>);
