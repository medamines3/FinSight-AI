import {useEffect,useRef} from 'react';
import {X} from 'lucide-react';
import {AiLogo} from './AiLogo';
import {tr} from '@/lib/i18n';

export function Unavailable({close}:{close:()=>void}) {
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const dialog=ref.current!;dialog.showModal();return ()=>dialog.close()},[]);
 return <dialog ref={ref} aria-labelledby="ai-title" onCancel={close}
   onClick={e=>{if(e.target===ref.current) close()}}
   className="m-auto rounded-2xl w-[min(92vw,410px)] shadow-2xl border border-[var(--fs-line)] bg-[var(--fs-surface)] text-[var(--fs-ink)] backdrop:bg-black/50 backdrop:backdrop-blur-sm">
   <div className="p-6">
    <div className="flex items-center justify-between mb-4 text-[var(--fs-accent)]">
     <AiLogo variant="prism" size={26}/><button className="p-2 cursor-pointer" aria-label={tr('Schließen','Close')} onClick={close}><X size={18}/></button>
    </div>
    <h2 className="text-xl font-semibold mb-2" id="ai-title">{tr('KI-Funktion derzeit nicht verfügbar','AI feature currently unavailable')}</h2>
    <p className="text-sm leading-6 text-[var(--fs-ink-2)]">{tr('Diese Funktion ist nur in der privaten Version von FinSight AI verfügbar. Ihre Daten bleiben im Browser.','This feature is only available in the private version of FinSight AI. Your data stays in your browser.')}</p>
    <button className="mt-6 w-full rounded-lg bg-[var(--fs-accent)] text-white dark:text-[#070d1c] py-2 font-semibold cursor-pointer" onClick={close}>{tr('Verstanden','Got it')}</button>
   </div>
 </dialog>
}
