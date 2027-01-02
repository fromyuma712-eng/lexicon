// 見出し・記号の部品
// 節の見出し：名と、要るときだけ右肩の一言
function secHead(name,meta){return '<div class="sec"><h2>'+name+'</h2>'+(meta?'<span class="sec-meta">'+meta+'</span>':'')+'</div>'}
// 記号は字ではなく図形で描く（✕ △ ○ ◎）
var MARKS=['<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>','<path d="M8 2.75l5.75 10.5H2.25z"/>',
  '<circle cx="8" cy="8" r="5.5"/>','<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2.25"/>'];
function mark(g){return '<svg class="mk" viewBox="0 0 16 16" aria-hidden="true">'+MARKS[g]+'</svg>'}
var SPK='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.75 7.25h3.5l4.5-3.75v13l-4.5-3.75h-3.5z"/><path d="M13.25 7.25a3.9 3.9 0 0 1 0 5.5M15.75 4.75a7.4 7.4 0 0 1 0 10.5"/></svg>';
