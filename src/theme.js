function applyTheme(){var t='auto';try{t=localStorage.getItem('lexTheme')||'auto'}catch(e){}
var d=t==='dark'||(t!=='light'&&!(window.matchMedia&&matchMedia('(prefers-color-scheme:light)').matches)),r=document.documentElement;
r.dataset.theme=d?'dark':'light';var m=document.querySelector('meta[name=theme-color]');if(m)m.content=d?'#22303C':'#E7E4DE';
document.querySelectorAll('[data-th]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.th===t)});
if(window.FAN&&FAN.obj)FAN.obj.colors()}
applyTheme();if(window.matchMedia)matchMedia('(prefers-color-scheme:light)').addEventListener('change',applyTheme);
