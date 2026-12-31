/*
 * One class each, so that a site's own CSS can change anything. Colors come from
 * the page: `Canvas` and `CanvasText` are light or dark with its color scheme. The
 * variables weigh nothing, so `.pm { --pm-bg: … }` in a site's CSS always counts more.
 */
const base = `
:where(.pm){--pm-ink:CanvasText;--pm-bg:Canvas;--pm-soft:color-mix(in srgb,var(--pm-ink) 7%,var(--pm-bg));--pm-line:color-mix(in srgb,var(--pm-ink) 16%,var(--pm-bg));--pm-quiet:color-mix(in srgb,var(--pm-ink) 68%,var(--pm-bg));--pm-button-bg:var(--pm-ink);--pm-button-ink:var(--pm-bg);--pm-radius:8px;--pm-gap:4px;line-height:1.4}
:where([data-theme=light],.light) :where(.pm){color-scheme:light}
:where([data-theme=dark],.dark) :where(.pm){color-scheme:dark}
.pm *,.pm *::before,.pm *::after{box-sizing:border-box}
.pm ul{margin:0;padding:0;list-style:none}
.pm li{margin:0}
.pm a{color:inherit;text-decoration:none}
.pm button{margin:0;border:0;background:none;color:inherit;font:inherit;letter-spacing:inherit;cursor:pointer}
.pm :is(a,button):focus-visible{outline:2px solid currentColor;outline-offset:2px}
.pm__arrow{flex:none;width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.pm [aria-expanded=true]>.pm__arrow{transform:rotate(180deg)}
.pm__text{display:block;color:var(--pm-quiet);font-size:.875em;font-weight:400}
.pm__bar{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pm-gap)}
.pm__entry{position:relative;display:flex;align-items:center}
.pm__top{display:flex;align-items:center;gap:6px;min-height:40px;padding:6px 12px!important;border-radius:var(--pm-radius);text-align:start}
.pm__top:hover{text-decoration:underline;text-underline-offset:4px}
.pm__top[aria-current=page],.pm__entry[data-inside=true]>.pm__top{text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:2px}
.pm__top--link{padding-inline-end:4px!important}
.pm__more{display:grid;place-items:center;min-width:28px;min-height:40px;padding:0!important;border-radius:var(--pm-radius)}
.pm .pm__button{min-height:40px;padding:8px 18px!important;border-radius:var(--pm-radius);background:var(--pm-button-bg);color:var(--pm-button-ink);text-decoration:none}
.pm .pm__button:hover{opacity:.88}
.pm__panel{position:absolute;z-index:50;inset-block-start:100%;inset-inline-start:0;width:max-content;min-width:200px;max-width:min(320px,calc(100vw - 32px));margin-top:6px;padding:8px;border:1px solid var(--pm-line);border-radius:calc(var(--pm-radius) + 4px);background:var(--pm-bg);color:var(--pm-ink);box-shadow:0 10px 30px rgb(0 0 0/.14);font-weight:400}
.pm__panel::before{content:'';position:absolute;inset:-7px 0 auto;height:7px}
.pm__panel[hidden]{display:none}
.pm__panel[data-groups=true]{max-width:min(820px,calc(100vw - 32px))}
.pm__panel[data-groups=true]>ul{display:grid;grid-template-columns:repeat(var(--pm-columns),minmax(170px,1fr));gap:12px 16px}
.pm__link{display:block;padding:8px 12px;border-radius:var(--pm-radius)}
a.pm__link:hover{background:var(--pm-soft)}
.pm__link[aria-current=page]{background:var(--pm-soft);font-weight:600}
.pm__name{font-weight:600}
.pm__open{display:none;align-items:center;gap:10px;min-height:44px;padding:8px 12px!important;border-radius:var(--pm-radius)}
.pm__open svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round}
.pm__drawer{position:fixed;inset:0 0 0 auto;width:min(400px,100vw);max-width:none;height:100dvh;max-height:none;margin:0;padding:12px 16px 32px;border:0;background:var(--pm-bg);color:var(--pm-ink);overflow-y:auto;overscroll-behavior:contain;font-weight:400}
.pm__drawer:not([open]){display:none}
.pm__drawer::backdrop{background:rgb(0 0 0/.45)}
[dir=rtl] .pm__drawer{inset:0 auto 0 0}
.pm__drawer[data-still=true]{width:100%;z-index:60}
.pm__head{display:flex;align-items:center;justify-content:flex-end;min-height:48px;margin-bottom:8px}
.pm__close{min-height:44px;padding:8px 12px!important;border-radius:var(--pm-radius)}
.pm__row{display:flex;align-items:stretch;border-top:1px solid var(--pm-line)}
.pm__drawer ul ul .pm__row{border:0}
.pm__drawer ul ul{padding:0 0 10px 16px}
[dir=rtl] .pm__drawer ul ul{padding:0 16px 10px 0}
.pm__drawer .pm__link{flex:1;display:flex;flex-direction:column;justify-content:center;min-height:48px;padding-inline:4px;border-radius:0;text-align:start}
.pm__drawer .pm__link[aria-current=page]{background:none;text-decoration:underline;text-underline-offset:4px}
.pm__drawer .pm__toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:1;min-height:48px;padding:8px 4px;text-align:start}
.pm__drawer .pm__toggle>.pm__arrow{width:16px;height:16px;margin-inline-end:12px}
.pm__drawer .pm__more{flex:none;width:52px;min-height:48px}.pm__drawer .pm__more .pm__arrow{width:16px;height:16px}
.pm__drawer .pm__button{display:block;width:100%;margin-block:10px;padding:12px 18px!important;text-align:center}
.pm__columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:28px 32px}
.pm__columns[data-flat=true]{display:flex;flex-wrap:wrap;gap:4px 24px}
.pm :is(.pm__columns,.pm__list) .pm__link{padding:5px 0;border-radius:0}
.pm :is(.pm__columns,.pm__list) a.pm__link:hover{background:none;text-decoration:underline;text-underline-offset:4px}
.pm :is(.pm__columns,.pm__list) .pm__link[aria-current=page]{background:none}
.pm :is(.pm__columns,.pm__list) .pm__text{color:inherit;opacity:.75}
.pm :is(.pm__columns ul ul,.pm__list ul){padding-inline-start:16px}
:root:has(.pm__drawer[open]:not([data-still])){overflow:hidden}
@media (forced-colors:active){.pm__panel{border-color:CanvasText}.pm .pm__button{border:1px solid ButtonText}}
`

/** The width belongs to the menu, so each one on a page can have its own. */
export const widthStyles = (width: number) => `
@media (max-width:${Math.max(0, width - 0.02)}px){.pm[data-width="${width}"]>.pm__bar{display:none}.pm[data-width="${width}"]>.pm__open{display:inline-flex}.pm[data-width="${width}"] [data-show=larger]{display:none}}
@media (min-width:${width}px){.pm[data-width="${width}"] [data-show=phone]{display:none}}
`
export const menuStyles = base
