// These two close-up studies use their own camera rigs and terrain scales.
// Pause the main view while they are in use, then release their WebGL contexts.
// Never navigate the exploration page or pass a caller-supplied frame URL.
const $=id=>document.getElementById(id);
export function openFieldStudy({kind,params},{walk,notebook,focus}){
  const panel=$('field-study'),status=$('study-status'),enter=$('study-walk');
  if(panel.open)return;
  const botany=kind==='botanical';
  const url=new URL(botany?'../botanical/index.html':'../llaviucu/index.html',import.meta.url);
  const key=botany?'plant':'stop';
  if(params.has(key))url.searchParams.set(key,params.get(key));
  url.searchParams.set('inPlayer','1');
  const frame=document.createElement('iframe');
  frame.title=$('study-title').textContent=botany?'Botanical walk':'Llaviucu field walk';
  enter.textContent=botany?'Walk Ruta 1':'Explore Llaviucu';
  enter.disabled=true;
  $('study-back').onclick=()=>panel.close();
  status.hidden=false;
  status.textContent='Opening the field walk…';
  let next;
  panel.onclose=()=>{
    frame.remove();
    enter.onclick=panel.onclose=null;
    focus();
    next?.();
  };
  // The header is always available, including on low-memory devices where
  // the second renderer may be unavailable.
  frame.onload=()=>{
    if(!panel.open)return;
    const doc=frame.contentDocument;
    if(!doc?.querySelector('main')){
      status.textContent='The field walk could not load. You can return to your outing.';
      frame.hidden=true;
      return;
    }
    status.hidden=true;
    const back=doc.querySelector('header a');
    if(!botany)doc.querySelector('header')?.remove();
    else if(back)back.style.visibility='hidden';
    doc.addEventListener('keydown',e=>{
      if(e.key==='Escape' && !doc.querySelector('dialog[open]')){
        e.preventDefault();
        panel.close();
      }
    });
    doc.addEventListener('click',event=>{
      const link=event.target.closest('a[href]');
      if(!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
      if(link.id==='open-notebook'){
        const entry=new URL(link.href).searchParams.get('notebook');
        event.preventDefault();
        const photoId=Number(link.dataset.photo)||undefined;
        next=()=>notebook.open(entry,photoId);
        panel.close();
      }else if(link===back){
        event.preventDefault();panel.close();
      }else if(link.closest('.source')){
        link.target='_blank';link.rel='noopener noreferrer';
      }
    });
    enter.disabled=false;
    enter.onclick=()=>{
      // The valley's detailed six-stop model is illustrative. Rejoin the
      // mapped valley trail, never treat its local metres as GPS positions.
      const index=botany?Number(doc.querySelector('#index')?.value):null;
      next=()=>walk(botany?index:null);
      panel.close();
    };
  };
  frame.src=url.href;
  panel.append(frame);
  panel.showModal();
  $('study-back').focus({preventScroll:true});
}
