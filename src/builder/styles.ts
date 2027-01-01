/** The builder's own styles, on top of the Payload admin's colors in light and dark. */
export const builderStyles = `
.pmb{--bg:var(--theme-bg,var(--color-bg,#fff));--input:var(--theme-input-bg,var(--color-bg,#fff));--soft:var(--theme-elevation-50,color-mix(in srgb,var(--color-bg-inverse,#2f2f2f) 5%,var(--color-bg,#fff)));--fill:var(--theme-elevation-100,color-mix(in srgb,var(--color-bg-inverse,#2f2f2f) 9%,var(--color-bg,#fff)));--line:var(--theme-elevation-150,color-mix(in srgb,var(--color-bg-inverse,#2f2f2f) 16%,var(--color-bg,#fff)));--line2:var(--theme-elevation-450,color-mix(in srgb,var(--color-bg-inverse,#2f2f2f) 61%,var(--color-bg,#fff)));--mut:var(--theme-elevation-600,color-mix(in srgb,var(--color-bg-inverse,#2f2f2f) 73%,var(--color-bg,#fff)));--ink:var(--theme-elevation-800,var(--color-bg-inverse,#2f2f2f));--strong:var(--theme-elevation-1000,var(--color-bg-inverse,#000));--inv:var(--theme-elevation-0,var(--color-bg,#fff));--blue:#0b6187;--blue-soft:#e8f3f9;--err:#a12f2f;
display:flex;flex-direction:column;min-height:560px;height:calc(100dvh - var(--pmb-top,130px));background:var(--bg);color:var(--ink);font-size:14px;line-height:1.45;border-top:1px solid var(--line)}
[data-theme=dark] .pmb{--blue:#7dccf8;--blue-soft:#132c3a;--err:#fd9a92}
.pmb--full{position:fixed;inset:0;z-index:60;height:100dvh;border:0}
.pmb *,.pmb *::before,.pmb *::after{box-sizing:border-box}
:where(.pmb) :is(h2,h3,p,ul){margin:0}
:where(.pmb) ul{padding:0;list-style:none}
:where(.pmb) :is(button,input,select){font:inherit;color:inherit;letter-spacing:inherit}
.pmb button{cursor:pointer}
.pmb button:disabled{cursor:default;opacity:.4}
.pmb :focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.pmb-icon{flex:none;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
.pmb-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:10px 24px;border-bottom:1px solid var(--line)}
.pmb-bar__title{flex:1 1 200px;min-width:0;height:40px;padding:0 10px;margin-inline-start:-10px;border:1px solid transparent;border-radius:4px;background:none;font-size:17px!important;font-weight:600;color:var(--strong)!important;text-overflow:ellipsis}
.pmb-bar__title:hover{border-color:var(--line)}
.pmb-bar__title:focus{border-color:var(--line2);outline-offset:0}
.pmb-bar__pair{display:flex;gap:10px}
.pmb-bar__language{width:130px}
.pmb-status{color:var(--mut);padding-inline:4px;white-space:nowrap}
.pmb-status--bad{color:var(--err);white-space:normal}
.pmb-iconbutton{display:grid;place-items:center;flex:none;width:36px;height:36px;padding:0;border:0;border-radius:4px;background:transparent}
.pmb-iconbutton:not(:disabled):hover{background:var(--fill)}
.pmb-iconbutton--line{width:40px;height:40px;border:1px solid var(--line)}
.pmb-button{min-height:40px;max-width:100%;padding:8px 16px;border:1px solid var(--line);border-radius:4px;background:var(--bg);font-weight:500!important}
.pmb-button:not(:disabled):hover{border-color:var(--line2)}
.pmb-button--main{border-color:var(--strong);background:var(--strong);color:var(--inv)!important}
.pmb-link{display:inline;min-height:28px;padding:0;border:0;background:none;text-decoration:underline;text-underline-offset:2px;text-align:start}
.pmb-segments{display:flex;gap:3px;padding:3px;border-radius:4px;background:var(--fill)}
.pmb-segments button{min-height:34px;padding:4px 16px;border:0;border-radius:3px;background:transparent;color:var(--mut);font-weight:500}
.pmb-segments button[aria-pressed=true]{background:var(--bg);color:var(--strong);box-shadow:0 1px 2px rgb(0 0 0/.12)}
.pmb-segments--wide button{flex:1;padding-inline:6px}
.pmb-note{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:6px 24px;min-height:40px;background:var(--blue-soft);color:var(--blue);border-bottom:1px solid var(--line)}
.pmb-note--bad{color:var(--err);background:var(--soft)}
.pmb-note__links{display:flex;flex:none;gap:18px}
.pmb-body{flex:1;min-height:0;display:grid;grid-template-columns:300px minmax(0,1fr) 340px}
.pmb-body>*{min-width:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--line2) transparent}
.pmb-side{padding:16px 12px 32px;border-inline-end:1px solid var(--line)}
.pmb-panel{padding:20px 20px 40px;border-inline-start:1px solid var(--line)}
.pmb-stage{background:var(--soft);padding:20px 24px 48px}
.pmb-stage__tools{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 20px;margin-bottom:14px}
.pmb-room{overflow:hidden}
.pmb-screen{margin:0 auto;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff}
.pmb-screen iframe{display:block;border:0;transform-origin:0 0}
.pmb-stack{display:flex;flex-direction:column;gap:18px}
.pmb-panel__head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:36px;margin-bottom:12px}
.pmb h2{font-size:16px;line-height:1.35;font-weight:600;color:var(--strong);overflow-wrap:anywhere;min-width:0}
.pmb-panel__actions{display:flex;margin-inline-end:-8px}
.pmb-panel__actions .pmb-iconbutton{width:34px}
.pmb-fieldset{border:0;margin:0;padding:0;min-width:0}
.pmb-label{display:block;margin:0 0 6px;padding:0;font-weight:500;color:var(--ink)}
.pmb-input{display:block;width:100%;min-height:42px;margin:0;padding:9px 12px;border:1px solid var(--line);border-radius:4px;background:var(--input);line-height:1.5}
.pmb-input:hover{border-color:var(--line2)}
.pmb-input::placeholder{color:var(--mut);opacity:1}
.pmb-input[aria-invalid=true]{border-color:var(--err)}
.pmb-select{appearance:none;padding-inline-end:34px;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%);background-position:calc(100% - 18px) 55%,calc(100% - 13px) 55%;background-size:5px 5px;background-repeat:no-repeat}
[dir=rtl] .pmb-select{background-position:13px 55%,18px 55%}
.pmb-hint,.pmb-problem{margin-top:6px!important;color:var(--mut)}
.pmb-hint--indent{margin:2px 0 0 28px!important}
.pmb-problem{color:var(--err)}
.pmb-check{display:flex;align-items:center;gap:10px;min-height:32px;cursor:pointer}
.pmb-check input,.pmb-choice input{flex:none;width:18px;height:18px;margin:0;accent-color:var(--strong)}
.pmb-callout{padding:10px 14px;border-radius:6px;background:var(--blue-soft);color:var(--blue)}
.pmb-target>div{min-height:21px;overflow-wrap:anywhere}
.pmb-target strong{display:block;font-weight:600;color:var(--strong)}
.pmb-target__detail{display:block;color:var(--mut)}
.pmb-target .pmb-link{margin-top:4px}
.pmb-target__links{display:flex;gap:18px}
.pmb-target .pmb-problem{display:block}
.pmb-entries{margin:6px 0 8px!important}
.pmb-entry{position:relative}
.pmb-entry[data-dragging=true]{z-index:2}
.pmb-item{display:flex;align-items:center;gap:2px;border-radius:4px}
.pmb-item[data-on=true]{background:var(--fill)}
.pmb-entry[data-target=true] .pmb-item{box-shadow:inset 0 0 0 1px var(--line2)}
.pmb-entry[data-dragging=true] .pmb-item{background:var(--bg);box-shadow:0 0 0 1px var(--line2),0 8px 24px rgb(0 0 0/.18)}
.pmb-item__pick{flex:1;min-width:0;display:flex;align-items:center;gap:10px;min-height:40px;padding:6px 8px;border:0;border-radius:4px;background:none;text-align:start}
.pmb-item__pick:hover{background:var(--soft)}
.pmb-item[data-on=true] .pmb-item__pick:hover{background:none}
.pmb-item[data-hidden=true] .pmb-item__name{color:var(--mut)}
.pmb-item__name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.pmb-item__mark{flex:none;font-size:12px;font-weight:500;color:var(--blue)}
.pmb-item__mark--quiet{color:var(--mut);font-weight:400}
.pmb-grip{display:grid;place-items:center;flex:none;width:24px;height:40px;padding:0;border:0;border-radius:4px;background:none;color:var(--mut);cursor:grab!important;touch-action:none}
.pmb-grip .pmb-icon{stroke-width:2}
.pmb-fold{display:grid;place-items:center;flex:none;width:28px;height:40px;padding:0;border:0;border-radius:4px;background:none;color:var(--mut)}
.pmb-fold[aria-expanded=false] .pmb-icon{transform:rotate(-90deg)}
[dir=rtl] .pmb-fold[aria-expanded=false] .pmb-icon{transform:rotate(90deg)}
.pmb-add{width:100%;min-height:40px;border:1px dashed var(--line2);border-radius:4px;background:none;font-weight:500}
.pmb-add:hover{border-style:solid}
.pmb-add[aria-pressed=true]{border-style:solid;background:var(--fill)}
.pmb-none{padding:10px 8px;color:var(--mut)}
.pmb-picker{display:flex;flex-direction:column;gap:12px;min-height:100%}
.pmb-panel:has(.pmb-picker){padding-bottom:0}
.pmb-picker .pmb-panel__head{margin-bottom:0}
.pmb-choices{flex:1}
.pmb-choices h3{padding:14px 0 4px;font-size:14px;font-weight:600;color:var(--strong)}
.pmb-choice{display:flex;align-items:center;gap:12px;width:calc(100% + 16px);min-height:48px;margin-inline:-8px;padding:6px 8px;border:0;border-radius:4px;background:none;text-align:start;cursor:pointer}
.pmb-choice:hover{background:var(--soft)}
.pmb-choice[data-on=true]{background:var(--fill)}
.pmb-choice__text{flex:1;min-width:0}
.pmb-choice__name{display:block;color:var(--strong);overflow-wrap:anywhere}
.pmb-choice__detail{display:block;color:var(--mut);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pmb-choice__mark{flex:none;font-size:12px;color:var(--mut)}
.pmb-picker__foot{position:sticky;bottom:0;margin:0 -20px;padding:12px 20px 16px;border-top:1px solid var(--line);background:var(--bg);z-index:1}
.pmb-picker__foot .pmb-button{width:100%}
.pmb-waiting>span{display:flex;flex-direction:column;justify-content:center;gap:8px;height:48px}.pmb-waiting>span::before,.pmb-waiting>span::after{content:'';width:55%;height:10px;border-radius:5px;background:var(--fill)}.pmb-waiting>span::after{width:35%;height:8px}
.pmb-layouts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.pmb-layouts button{padding:10px 4px;border:1px solid var(--line);border-radius:4px;background:none}
.pmb-layouts button:not(:disabled):hover{border-color:var(--line2)}
.pmb-layouts button[aria-pressed=true]{border-color:var(--strong);box-shadow:inset 0 0 0 1px var(--strong)}
.pmb-layouts svg{display:block;width:40px;height:28px;margin:0 auto 6px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.pmb-menu{position:relative}.pmb-menu>button .pmb-icon{stroke-width:2.4}
.pmb-menu__list{position:absolute;z-index:20;inset-block-start:calc(100% + 4px);inset-inline-end:0;min-width:210px;padding:4px;border:1px solid var(--line2);border-radius:6px;background:var(--bg);box-shadow:0 8px 24px rgb(0 0 0/.18)}
.pmb-menu__list button{display:block;width:100%;min-height:38px;padding:6px 10px;border:0;border-radius:4px;background:none;text-align:start}
.pmb-menu__list button:is(:hover,:focus-visible){background:var(--fill)}
.pmb-danger{color:var(--err)!important}
.pmb-dialog{max-width:440px;margin:auto;padding:24px;border:1px solid var(--line2);border-radius:8px;background:var(--bg);color:var(--ink)}
.pmb-dialog::backdrop{background:rgb(0 0 0/.5)}
.pmb-dialog h2{font-size:18px}
.pmb-dialog p{margin-top:8px}
.pmb-dialog__actions{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}
.pmb-problems{padding:12px 24px!important;border-bottom:1px solid var(--line);background:var(--soft);max-height:180px;overflow-y:auto}
.pmb-problems li{display:flex;gap:10px;align-items:baseline;padding:2px 0;color:var(--err)}
.pmb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.pmb-start{height:auto;min-height:0;border:0}
.pmb-start>div{width:100%;max-width:460px;margin:0 auto;padding:40px 24px 64px}
.pmb-start h2{font-size:24px;margin-bottom:20px}
.pmb-start .pmb-choice{min-height:54px}.pmb-start .pmb-choice__detail{white-space:normal;overflow-wrap:anywhere}.pmb-start .pmb-waiting>span{height:54px}
.pmb-choice[data-closed]{cursor:default}.pmb-choice[data-closed]:hover{background:none}.pmb-choice[data-closed] .pmb-choice__name{color:var(--mut)}
@media (max-width:1240px){.pmb-body{grid-template-columns:250px minmax(0,1fr) 310px}.pmb-stage{padding-inline:14px}}
@media (max-width:960px){
.pmb{height:auto;min-height:0}.pmb--full{height:100dvh;overflow-y:auto}
.pmb-body{display:flex;flex-direction:column}.pmb-body>*{overflow:visible;border:0;border-bottom:1px solid var(--line)}
.pmb-panel{order:1;scroll-margin-top:12px}.pmb-stage{order:2}
.pmb-bar,.pmb-note,.pmb-problems{padding-inline:14px!important}
.pmb-picker{min-height:0}.pmb-choices{max-height:52dvh;overflow-y:auto;padding-inline:8px;margin-inline:-8px}
}
@media (max-width:560px){.pmb-segments button{padding-inline:11px}.pmb-bar__title{flex-basis:100%}.pmb-status{margin-inline-end:auto}.pmb-bar__language{width:110px}}
`
