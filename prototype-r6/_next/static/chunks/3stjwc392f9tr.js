(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,91715,e=>{"use strict";var t=e.i(85176),n=e.i(95539),r=e.i(50746),i=e.i(24602),l=e.i(138),a=e.i(45910),s=e.i(94289),o=e.i(45973);function c({projects:e}){let n=(0,o.r)(e),i=[];return n.noGo>0&&i.push(`${n.noGo} no-go`),n.ditunda>0&&i.push(`${n.ditunda} ditunda`),(0,t.jsxs)("div",{className:"flex min-w-0 flex-col gap-1.5",children:[(0,t.jsx)("style",{children:`
        .pipeline-track {
          display: flex;
          flex-wrap: nowrap;
          overflow-x: auto;
          overscroll-behavior-x: contain;
          -webkit-overflow-scrolling: touch;
          gap: 0;
          padding: 4px 2px 6px;
          margin: 0 -2px;
        }
        .pipeline-item {
          flex: 1 1 0;
          min-width: 4.6rem;
          list-style: none;
        }
        .pipeline-link {
          display: block;
          height: 100%;
          border-radius: 4px;
          text-decoration: none;
          color: inherit;
        }
        .pipeline-link:focus-visible {
          outline: 2px solid var(--ring, #07569d);
          outline-offset: 2px;
        }
        .pipeline-chevron {
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: 5px;
          min-height: 56px;
          padding: 6px 12px 6px 17px;
          clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 12px 50%);
        }
        .pipeline-item:first-child .pipeline-chevron {
          clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%);
          padding-left: 10px;
          border-radius: 8px 0 0 8px;
        }
        .pipeline-item:last-child .pipeline-chevron {
          border-radius: 0 8px 8px 0;
        }
        .pipeline-item + .pipeline-item {
          margin-left: -12px;
        }
        .pipeline-yellow .pipeline-chevron {
          background: #ffc700;
          color: #0f172a;
        }
        .pipeline-red .pipeline-chevron {
          background: #dc2626;
          color: #ffffff;
        }
        .pipeline-main {
          display: flex;
          min-width: 0;
          flex-direction: column;
          justify-content: center;
          gap: 1px;
        }
        .pipeline-item:first-child { flex-grow: 1.4; }
        .pipeline-ide {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          align-self: stretch;
          padding-right: 5px;
          border-right: 1px solid rgba(15, 23, 42, 0.25);
          line-height: 1.1;
        }
        .pipeline-ide-label {
          font-size: 0.58rem;
          font-weight: 700;
          white-space: nowrap;
        }
        .pipeline-ide-count {
          font-size: 1.05rem;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
        }
        .pipeline-kicker {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 0.3rem;
          font-weight: 800;
          line-height: 1.1;
        }
        .pipeline-num {
          font-size: 0.65rem;
          font-weight: 800;
          opacity: 0.85;
        }
        .pipeline-count-row {
          display: flex;
          align-items: center;
          gap: 0.3rem;
        }
        .pipeline-count {
          font-size: 1.2rem;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
          line-height: 1;
        }
        .pipeline-label {
          font-size: 0.62rem;
          font-weight: 700;
          line-height: 1.15;
          white-space: nowrap;
        }
        .pipeline-label-full { display: none; }
        .pipeline-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 1.05rem;
          height: 1.05rem;
          padding: 0 4px;
          border-radius: 999px;
          font-size: 0.6rem;
          font-weight: 800;
          line-height: 1;
          font-variant-numeric: tabular-nums;
        }
        .pipeline-yellow .pipeline-badge {
          background: #dc2626;
          color: #ffffff;
        }
        .pipeline-red .pipeline-badge {
          background: #ffffff;
          color: #b91c1c;
        }
        @media (min-width: 640px) {
          .pipeline-item { min-width: 0; }
          .pipeline-kicker { flex-direction: row; align-items: baseline; }
          .pipeline-chevron { min-height: 64px; padding: 8px 28px 8px 32px; }
          .pipeline-item:first-child .pipeline-chevron { padding-left: 16px; }
          .pipeline-label-full { display: inline; }
          .pipeline-label-short { display: none; }
          .pipeline-label { font-size: 0.8rem; }
          .pipeline-count { font-size: 1.5rem; }
          .pipeline-num { font-size: 0.8rem; }
          .pipeline-chevron { gap: 12px; }
          .pipeline-ide { padding-right: 12px; }
          .pipeline-ide-label { font-size: 0.72rem; }
          .pipeline-ide-br { display: none; }
          .pipeline-ide-count { font-size: 1.3rem; }
          .pipeline-item:first-child { flex-grow: 1.35; }
        }
      `}),(0,t.jsx)("nav",{"aria-label":"Tahap pipeline",children:(0,t.jsx)("ol",{className:"pipeline-track",children:n.stages.map((e,i)=>{let l=e.alertCount>0?`, ${e.alertCount} peringatan RAG merah atau eskalasi terbuka`:"",a=`${e.n} ${e.label}, ${e.count} proyek${l}`;return(0,t.jsx)("li",{className:`pipeline-item ${i%2==0?"pipeline-yellow":"pipeline-red"}`,children:(0,t.jsx)(r.default,{href:e.href,className:"pipeline-link","aria-label":0===i?`${a}. Ide masuk ${n.ideMasuk}, semua ide yang pernah diajukan`:a,children:(0,t.jsxs)("span",{className:"pipeline-chevron",children:[0===i?(0,t.jsxs)("span",{className:"pipeline-ide","data-testid":"ide-masuk",children:[(0,t.jsxs)("span",{className:"pipeline-ide-label",children:["Ide ",(0,t.jsx)("br",{className:"pipeline-ide-br"}),"masuk"]}),(0,t.jsx)("span",{className:"pipeline-ide-count",children:n.ideMasuk})]}):null,(0,t.jsxs)("span",{className:"pipeline-main",children:[(0,t.jsxs)("span",{className:"pipeline-kicker",children:[(0,t.jsx)("span",{className:"pipeline-num",children:e.n}),(0,t.jsxs)("span",{className:"pipeline-label",children:[(0,t.jsx)("span",{className:"pipeline-label-short",children:e.shortLabel}),(0,t.jsx)("span",{className:"pipeline-label-full",children:e.label})]})]}),(0,t.jsxs)("span",{className:"pipeline-count-row",children:[(0,t.jsx)("span",{className:"pipeline-count",children:e.count}),e.alertCount>0?(0,t.jsx)("span",{className:"pipeline-badge","aria-hidden":"true",children:e.alertCount}):null]})]})]})})},e.stage)})})}),i.length>0?(0,t.jsxs)("p",{className:"px-0.5 text-[11px] leading-snug text-muted-foreground",children:["Tidak dihitung di panah: ",i.join(", "),"."]}):null]})}var d=e.i(46474);e.s(["DashboardScreen",0,function(){let e=(0,i.useRouter)(),[o,p]=(0,n.useState)("berjalan"),u=new Date;return(0,t.jsx)(l.f,{title:"Dasbor",actions:(0,t.jsx)("span",{className:"text-[11px] leading-tight text-muted-foreground lg:text-xs",children:(0,a.C)((0,d.B$)(u))}),children:(0,t.jsx)(a.J,{rows:4,children:n=>{let i=n.projects.filter(e=>!e.archived),l=(0,t.jsx)(c,{projects:n.projects});if(0===i.length)return(0,t.jsxs)("div",{className:"flex flex-col gap-3 pb-6 min-w-0",children:[l,(0,t.jsx)(s.k,{title:"Belum ada ide",description:"Mulai dari Ide baru untuk mengajukan ide pertama.",action:"Mulai dari Ide baru",onAction:()=>e.push("/projects/new/"),icon:(0,t.jsx)("svg",{width:"28",height:"28",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.8","aria-hidden":"true",children:(0,t.jsx)("path",{d:"M12 5v14M5 12h14"})})})]});let f=(0,d.jy)(n,u);return(0,t.jsxs)("div",{className:"flex flex-col gap-3 pb-6 min-w-0",children:[l,(0,t.jsxs)("div",{className:"grid grid-cols-4 gap-2 lg:gap-3",children:[(0,t.jsxs)("div",{className:"ocard flex flex-col justify-between !gap-0 !p-2 lg:!p-3",children:[(0,t.jsx)("span",{className:"text-[11px] leading-tight text-muted-foreground lg:text-xs",children:"Proyek aktif"}),(0,t.jsx)("span",{className:"text-xl font-extrabold lg:text-2xl",children:f.active})]}),(0,t.jsxs)("div",{className:"ocard flex flex-col justify-between !gap-0 !p-2 lg:!p-3",children:[(0,t.jsx)("span",{className:"text-[11px] leading-tight text-muted-foreground lg:text-xs",children:"Selesai"}),(0,t.jsx)("span",{className:"text-xl font-extrabold lg:text-2xl",children:f.done})]}),(0,t.jsxs)("div",{className:"ocard flex flex-col justify-between !gap-0 !p-2 lg:!p-3",children:[(0,t.jsx)("span",{className:"text-[11px] leading-tight text-muted-foreground lg:text-xs",children:"Terlambat"}),(0,t.jsx)("span",{className:`text-xl font-extrabold lg:text-2xl ${f.late>0?"text-danger":""}`,children:f.late})]}),(0,t.jsxs)("div",{className:"ocard flex flex-col justify-between !gap-0 !p-2 lg:!p-3",children:[(0,t.jsx)("span",{className:"text-[11px] leading-tight text-muted-foreground lg:text-xs",children:"Rata-rata progress"}),(0,t.jsxs)("span",{className:"text-xl font-extrabold lg:text-2xl",children:[f.avgProgress,"%"]})]})]}),(0,t.jsxs)("div",{className:"flex gap-2 lg:hidden",children:[(0,t.jsxs)("button",{type:"button","aria-pressed":"berjalan"===o,className:`chip ${"berjalan"===o?"bg-primary text-primary-foreground font-medium":""}`,onClick:()=>p("berjalan"),children:["Berjalan (",f.running.length,")"]}),(0,t.jsxs)("button",{type:"button","aria-pressed":"update"===o,className:`chip ${"update"===o?"bg-primary text-primary-foreground font-medium":""}`,onClick:()=>p("update"),children:["Update (",f.timeline.length,")"]}),(0,t.jsx)("button",{type:"button","aria-pressed":"sebaran"===o,className:`chip ${"sebaran"===o?"bg-primary text-primary-foreground font-medium":""}`,onClick:()=>p("sebaran"),children:"Sebaran"})]}),(0,t.jsxs)("div",{className:"hidden lg:grid lg:grid-cols-3 gap-3",children:[(0,t.jsxs)("div",{className:"lg:col-span-2 flex flex-col gap-3",children:[(0,t.jsx)(a.a,{title:"Proyek berjalan",actions:(0,t.jsx)(r.default,{href:"/projects/",className:"text-xs font-semibold text-primary hover:underline",children:"Lihat semua"}),children:0===f.running.length?(0,t.jsx)("p",{className:"text-xs text-muted-foreground py-2",children:"Belum ada proyek yang sedang dikerjakan."}):(0,t.jsx)("div",{className:"flex flex-col divide-y divide-border",children:f.running.slice(0,5).map(e=>(0,t.jsxs)("div",{className:"py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3",children:[(0,t.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,t.jsx)(r.default,{href:`/projects/${e.project.id}/`,className:"block truncate text-sm font-semibold text-primary hover:underline",children:e.project.title}),(0,t.jsxs)("div",{className:"flex items-center gap-2 mt-0.5 text-xs text-muted-foreground flex-wrap",children:[(0,t.jsx)("span",{children:e.phaseTitle||(0,d._m)(e.project.stage)}),(0,t.jsx)("span",{children:"·"}),(0,t.jsx)("span",{children:e.daysLeft>=0?`Sisa ${e.daysLeft} hari`:`Lewat ${-e.daysLeft} hari`}),(0,t.jsx)(a.u,{late:e.late})]})]}),(0,t.jsx)("div",{className:"w-28 shrink-0 hidden sm:block",children:(0,t.jsx)(a.E,{value:e.progress})})]},e.project.id))})}),(0,t.jsxs)("div",{className:"grid grid-cols-1 md:grid-cols-2 gap-3",children:[(0,t.jsx)(a.a,{title:"Status PRD",children:(0,t.jsx)("div",{className:"flex flex-col gap-2 mt-1",children:f.byPrdStatus.map(e=>{let n=Math.max(1,...f.byPrdStatus.map(e=>e.count)),r=Math.round(e.count/n*100);return(0,t.jsxs)("div",{className:"flex flex-col gap-0.5 text-xs",children:[(0,t.jsxs)("div",{className:"flex justify-between",children:[(0,t.jsx)("span",{className:"text-muted-foreground",children:d.VH[e.status]}),(0,t.jsx)("span",{className:"font-medium",children:e.count})]}),(0,t.jsx)("div",{className:"h-1.5 w-full bg-muted rounded-full overflow-hidden",children:(0,t.jsx)("div",{className:"h-full bg-primary rounded-full",style:{width:`${r}%`}})})]},e.status)})})}),(0,t.jsx)(a.a,{title:"Progress per kategori",children:(0,t.jsx)("div",{className:"flex flex-col gap-2.5 mt-1",children:f.byCategory.map(e=>(0,t.jsxs)("div",{className:"flex flex-col gap-1 text-xs",children:[(0,t.jsx)("div",{className:"flex justify-between items-center",children:(0,t.jsxs)("span",{className:"font-medium truncate max-w-[140px]",title:e.category,children:[e.category," (",e.count,")"]})}),(0,t.jsx)(a.E,{value:e.avgProgress})]},e.category))})})]})]}),(0,t.jsx)("div",{className:"flex flex-col gap-3",children:(0,t.jsx)(a.a,{title:"Update harian terbaru",actions:(0,t.jsx)(r.default,{href:"/reports/",className:"text-xs font-semibold text-primary hover:underline",children:"Lihat laporan"}),children:0===f.timeline.length?(0,t.jsx)("p",{className:"text-xs text-muted-foreground py-2",children:"Belum ada update harian."}):(0,t.jsx)("div",{className:"flex flex-col divide-y divide-border",children:f.timeline.slice(0,5).map(e=>(0,t.jsxs)("div",{className:"py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1 min-w-0",children:[(0,t.jsx)(r.default,{href:`/projects/${e.project.id}/`,className:"block truncate text-xs font-semibold text-primary hover:underline",children:e.project.title}),(0,t.jsx)("p",{className:"text-xs text-foreground line-clamp-2 break-words whitespace-pre-wrap",children:e.update.body}),(0,t.jsxs)("p",{className:"text-[11px] text-muted-foreground",children:[(0,d.dw)(n,e.update.authorId)," · ",(0,a.r)(e.update.at)]})]},e.update.id))})})})]}),(0,t.jsxs)("div",{className:"flex flex-col gap-3 lg:hidden",children:["berjalan"===o&&(0,t.jsx)(a.a,{title:"Proyek berjalan",actions:(0,t.jsx)(r.default,{href:"/projects/",className:"text-xs font-semibold text-primary hover:underline",children:"Lihat semua"}),children:0===f.running.length?(0,t.jsx)("p",{className:"text-xs text-muted-foreground py-2",children:"Belum ada proyek yang sedang dikerjakan."}):(0,t.jsx)("div",{className:"flex flex-col divide-y divide-border",children:f.running.slice(0,3).map(e=>(0,t.jsxs)("div",{className:"py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1.5 min-w-0",children:[(0,t.jsxs)("div",{className:"flex items-center justify-between gap-2",children:[(0,t.jsx)(r.default,{href:`/projects/${e.project.id}/`,className:"block truncate text-sm font-semibold text-primary hover:underline",children:e.project.title}),(0,t.jsx)(a.u,{late:e.late})]}),(0,t.jsxs)("div",{className:"flex items-center gap-2 text-xs text-muted-foreground",children:[(0,t.jsx)("span",{children:e.phaseTitle||(0,d._m)(e.project.stage)}),(0,t.jsx)("span",{children:"·"}),(0,t.jsx)("span",{children:e.daysLeft>=0?`Sisa ${e.daysLeft} hari`:`Lewat ${-e.daysLeft} hari`})]}),(0,t.jsx)(a.E,{value:e.progress})]},e.project.id))})}),"update"===o&&(0,t.jsx)(a.a,{title:"Update harian terbaru",actions:(0,t.jsx)(r.default,{href:"/reports/",className:"text-xs font-semibold text-primary hover:underline",children:"Lihat laporan"}),children:0===f.timeline.length?(0,t.jsx)("p",{className:"text-xs text-muted-foreground py-2",children:"Belum ada update harian."}):(0,t.jsx)("div",{className:"flex flex-col divide-y divide-border",children:f.timeline.slice(0,3).map(e=>(0,t.jsxs)("div",{className:"py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1 min-w-0",children:[(0,t.jsx)(r.default,{href:`/projects/${e.project.id}/`,className:"block truncate text-xs font-semibold text-primary hover:underline",children:e.project.title}),(0,t.jsx)("p",{className:"text-xs text-foreground line-clamp-2 break-words whitespace-pre-wrap",children:e.update.body}),(0,t.jsxs)("p",{className:"text-[11px] text-muted-foreground",children:[(0,d.dw)(n,e.update.authorId)," · ",(0,a.r)(e.update.at)]})]},e.update.id))})}),"sebaran"===o&&(0,t.jsxs)("div",{className:"flex flex-col gap-3",children:[(0,t.jsx)(a.a,{title:"Status PRD",children:(0,t.jsx)("div",{className:"flex flex-wrap gap-2 mt-1",children:f.byPrdStatus.map(e=>(0,t.jsxs)("span",{className:"chip text-xs",children:[d.VH[e.status],": ",(0,t.jsx)("strong",{className:"ml-1",children:e.count})]},e.status))})}),(0,t.jsx)(a.a,{title:"Progress per kategori",children:(0,t.jsx)("div",{className:"flex flex-col gap-2.5 mt-1",children:f.byCategory.map(e=>(0,t.jsxs)("div",{className:"flex flex-col gap-1 text-xs",children:[(0,t.jsx)("div",{className:"flex justify-between items-center",children:(0,t.jsxs)("span",{className:"font-medium truncate",title:e.category,children:[e.category," (",e.count,")"]})}),(0,t.jsx)(a.E,{value:e.avgProgress})]},e.category))})})]})]})]})}})})}],91715)},50746,(e,t,n)=>{"use strict";e.i(20048),Object.defineProperty(n,"__esModule",{value:!0});var r={default:function(){return g},useLinkStatus:function(){return b}};for(var i in r)Object.defineProperty(n,i,{enumerable:!0,get:r[i]});let l=e.r(56421),a=e.r(85176),s=l._(e.r(95539)),o=e.r(41369),c=e.r(83453),d=e.r(18461),p=e.r(43936),u=e.r(33452),f=e.r(82963),x=e.r(1146),h=e.r(7877),m=e.r(68847);function g(t){var n;let r,i,l,[g,b]=(0,s.useOptimistic)(x.IDLE_LINK_STATUS),y=(0,s.useRef)(null),{href:v,as:N,children:w,prefetch:k=null,passHref:P,replace:$,shallow:S,scroll:C,onClick:E,onMouseEnter:L,onTouchStart:T,legacyBehavior:_=!1,onNavigate:M,transitionTypes:O,ref:R,unstable_dynamicOnHover:I,...B}=t;r=w,_&&("string"==typeof r||"number"==typeof r)&&(r=(0,a.jsx)("a",{children:r}));let U=s.default.useContext(c.AppRouterContext),A=!1!==k,z=!1===k?"none":!0===k?"full":"auto",D="none"!==z?"auto"===z?m.FetchStrategy.PPR:m.FetchStrategy.Full:m.FetchStrategy.PPR,F="string"==typeof(n=N||v)?n:(0,o.formatUrl)(n);if(_){if(r?.$$typeof===Symbol.for("react.lazy"))throw Error("`<Link legacyBehavior>` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's `<a>` tag.");i=s.default.Children.only(r)}let K=_?i&&"object"==typeof i&&i.ref:R,G,V=s.default.useCallback(e=>(null!==U&&(y.current=(0,x.mountLinkInstance)(e,F,U,D,A,b,G)),()=>{y.current&&((0,x.unmountLinkForCurrentNavigation)(y.current),y.current=null),(0,x.unmountPrefetchableInstance)(e)}),[A,F,U,D,b,G]),W={ref:(0,d.useMergedRef)(V,K),onClick(t){_||"function"!=typeof E||E(t),_&&i.props&&"function"==typeof i.props.onClick&&i.props.onClick(t),!U||t.defaultPrevented||function(t,n,r,i,l,a,s,o="none"){if("u">typeof window){let c,{nodeName:d}=t.currentTarget;if("A"===d.toUpperCase()&&((c=t.currentTarget.getAttribute("target"))&&"_self"!==c||t.metaKey||t.ctrlKey||t.shiftKey||t.altKey||t.nativeEvent&&2===t.nativeEvent.which)||t.currentTarget.hasAttribute("download"))return;if(!(0,h.isLocalURL)(n)){i&&(t.preventDefault(),location.replace(n));return}if(t.preventDefault(),a){let e=!1;if(a({preventDefault:()=>{e=!0}}),e)return}let{navigate:p}=e.r(91368);p(n,i?"replace":"push",!1===l?f.ScrollBehavior.NoScroll:f.ScrollBehavior.Default,r.current,s,o)}}(t,F,y,$,C,M,O,z)},onMouseEnter(e){_||"function"!=typeof L||L(e),_&&i.props&&"function"==typeof i.props.onMouseEnter&&i.props.onMouseEnter(e),U&&A&&(0,x.onNavigationIntent)(e.currentTarget,!0===I)},onTouchStart:function(e){_||"function"!=typeof T||T(e),_&&i.props&&"function"==typeof i.props.onTouchStart&&i.props.onTouchStart(e),U&&A&&(0,x.onNavigationIntent)(e.currentTarget,!0===I)}};return(0,p.isAbsoluteUrl)(F)?W.href=F:_&&!P&&("a"!==i.type||"href"in i.props)||(W.href=(0,u.addBasePath)(F)),l=_?s.default.cloneElement(i,W):(0,a.jsx)("a",{...B,...W,children:r}),(0,a.jsx)(j.Provider,{value:g,children:l})}let j=(0,s.createContext)(x.IDLE_LINK_STATUS),b=()=>(0,s.useContext)(j);("function"==typeof n.default||"object"==typeof n.default&&null!==n.default)&&void 0===n.default.__esModule&&(Object.defineProperty(n.default,"__esModule",{value:!0}),Object.assign(n.default,n),t.exports=n.default)},18461,(e,t,n)=>{"use strict";Object.defineProperty(n,"__esModule",{value:!0}),Object.defineProperty(n,"useMergedRef",{enumerable:!0,get:function(){return i}});let r=e.r(95539);function i(e,t){let n=(0,r.useRef)(null),i=(0,r.useRef)(null);return(0,r.useCallback)(r=>{if(null===r){let e=n.current;e&&(n.current=null,e());let t=i.current;t&&(i.current=null,t())}else e&&(n.current=l(e,r)),t&&(i.current=l(t,r))},[e,t])}function l(e,t){if("function"!=typeof e)return e.current=t,()=>{e.current=null};{let n=e(t);return"function"==typeof n?n:()=>e(null)}}("function"==typeof n.default||"object"==typeof n.default&&null!==n.default)&&void 0===n.default.__esModule&&(Object.defineProperty(n.default,"__esModule",{value:!0}),Object.assign(n.default,n),t.exports=n.default)},41369,(e,t,n)=>{"use strict";e.i(20048),Object.defineProperty(n,"__esModule",{value:!0});var r={formatUrl:function(){return s},formatWithValidation:function(){return c},urlObjectKeys:function(){return o}};for(var i in r)Object.defineProperty(n,i,{enumerable:!0,get:r[i]});let l=e.r(56421)._(e.r(7530)),a=/https?|ftp|gopher|file/;function s(e){let{auth:t,hostname:n}=e,r=e.protocol||"",i=e.pathname||"",s=e.hash||"",o=e.query||"",c=!1;t=t?encodeURIComponent(t).replace(/%3A/i,":")+"@":"",e.host?c=t+e.host:n&&(c=t+(~n.indexOf(":")?`[${n}]`:n),e.port&&(c+=":"+e.port)),o&&"object"==typeof o&&(o=String(l.urlQueryToSearchParams(o)));let d=e.search||o&&`?${o}`||"";return r&&!r.endsWith(":")&&(r+=":"),e.slashes||(!r||a.test(r))&&!1!==c?(c="//"+(c||""),i&&"/"!==i[0]&&(i="/"+i)):c||(c=""),s&&"#"!==s[0]&&(s="#"+s),d&&"?"!==d[0]&&(d="?"+d),i=i.replace(/[?#]/g,encodeURIComponent),d=d.replace("#","%23"),`${r}${c}${i}${d}${s}`}let o=["auth","hash","host","hostname","href","path","pathname","port","protocol","query","search","slashes"];function c(e){return s(e)}},7877,(e,t,n)=>{"use strict";Object.defineProperty(n,"__esModule",{value:!0}),Object.defineProperty(n,"isLocalURL",{enumerable:!0,get:function(){return l}});let r=e.r(43936),i=e.r(31521);function l(e){if(!(0,r.isAbsoluteUrl)(e))return!0;try{let t=(0,r.getLocationOrigin)(),n=new URL(e,t);return n.origin===t&&(0,i.hasBasePath)(n.pathname)}catch(e){return!1}}},43936,(e,t,n)=>{"use strict";e.i(20048),Object.defineProperty(n,"__esModule",{value:!0});var r={DecodeError:function(){return g},MiddlewareNotFoundError:function(){return v},MissingStaticPage:function(){return y},NormalizeError:function(){return j},PageNotFoundError:function(){return b},SP:function(){return h},ST:function(){return m},WEB_VITALS:function(){return l},execOnce:function(){return a},getDisplayName:function(){return p},getLocationOrigin:function(){return c},getURL:function(){return d},isAbsoluteUrl:function(){return o},isResSent:function(){return u},loadGetInitialProps:function(){return x},normalizeRepeatedSlashes:function(){return f},stringifyError:function(){return N}};for(var i in r)Object.defineProperty(n,i,{enumerable:!0,get:r[i]});let l=["CLS","FCP","INP","LCP","TTFB"];function a(e){let t,n=!1;return(...r)=>(n||(n=!0,t=e(...r)),t)}let s=/^[a-zA-Z][a-zA-Z\d+\-.]*?:/,o=e=>{let t=e.charCodeAt(0);return!!(t>=65&&t<=90||t>=97&&t<=122)&&s.test(e)};function c(){let{protocol:e,hostname:t,port:n}=window.location;return`${e}//${t}${n?":"+n:""}`}function d(){let{href:e}=window.location,t=c();return e.substring(t.length)}function p(e){return"string"==typeof e?e:e.displayName||e.name||"Unknown"}function u(e){return e.finished||e.headersSent}function f(e){let t=e.split("?");return t[0].replace(/\\/g,"/").replace(/\/\/+/g,"/")+(t[1]?`?${t.slice(1).join("?")}`:"")}async function x(e,t){let n=t.res||t.ctx&&t.ctx.res;if(!e.getInitialProps)return t.ctx&&t.Component?{pageProps:await x(t.Component,t.ctx)}:{};let r=await e.getInitialProps(t);if(n&&u(n))return r;if(!r)throw Error(`"${p(e)}.getInitialProps()" should resolve to an object. But found "${r}" instead.`);return r}let h="u">typeof performance,m=h&&["mark","measure","getEntriesByName"].every(e=>"function"==typeof performance[e]);class g extends Error{}class j extends Error{}class b extends Error{constructor(e){super(),this.code="ENOENT",this.name="PageNotFoundError",this.message=`Cannot find module for page: ${e}`}}class y extends Error{constructor(e,t){super(),this.message=`Failed to load static file for page: ${e} ${t}`}}class v extends Error{constructor(){super(),this.code="ENOENT",this.message="Cannot find the middleware module"}}function N(e){return JSON.stringify({message:e.message,stack:e.stack})}}]);