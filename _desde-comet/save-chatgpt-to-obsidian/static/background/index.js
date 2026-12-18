var e,t;"function"==typeof(e=globalThis.define)&&(t=e,e=null),function(t,r,a,s,o){var n="undefined"!=typeof globalThis?globalThis:"undefined"!=typeof self?self:"undefined"!=typeof window?window:"undefined"!=typeof global?global:{},i="function"==typeof n[s]&&n[s],l=i.cache||{},m="undefined"!=typeof module&&"function"==typeof module.require&&module.require.bind(module);function d(e,r){if(!l[e]){if(!t[e]){var a="function"==typeof n[s]&&n[s];if(!r&&a)return a(e,!0);if(i)return i(e,!0);if(m&&"string"==typeof e)return m(e);var o=Error("Cannot find module '"+e+"'");throw o.code="MODULE_NOT_FOUND",o}g.resolve=function(r){var a=t[e][1][r];return null!=a?a:r},g.cache={};var c=l[e]=new d.Module(e);t[e][0].call(c.exports,g,c,c.exports,this)}return l[e].exports;function g(e){var t=g.resolve(e);return!1===t?{}:d(t)}}d.isParcelRequire=!0,d.Module=function(e){this.id=e,this.bundle=d,this.exports={}},d.modules=t,d.cache=l,d.parent=i,d.register=function(e,r){t[e]=[function(e,t){t.exports=r},{}]},Object.defineProperty(d,"root",{get:function(){return n[s]}}),n[s]=d;for(var c=0;c<r.length;c++)d(r[c]);if(a){var g=d(a);"object"==typeof exports&&"undefined"!=typeof module?module.exports=g:"function"==typeof e&&e.amd?e(function(){return g}):o&&(this[o]=g)}}({kgW6q:[function(e,t,r){e("../../../background")},{"../../../background":"8VaxY"}],"8VaxY":[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"i18n",()=>I);var s=e("./utils/browser-download");e("./utils/stored-array");var o=e("webextension-polyfill"),n=a.interopDefault(o),i=e("./utils/chatgpt-library-actions"),l=e("./utils/chatgpt-library-download"),m=e("./utils/download-folder"),d=e("./utils/account"),c=e("./utils/aisaver-account-api");console.info("chrome-ext template-vue-ts background script");let g="AI_SAVER_AUTH_COMPLETE",p="AI_SAVER_AUTH_LOGOUT",u=e=>!!(e&&"object"==typeof e&&"string"==typeof e.email&&"string"==typeof e.id),f=e=>{try{let t=new URL(e);if("https:"!==t.protocol)return!1;let r=t.hostname.toLowerCase();return"chatgpt2notion.com"===r||r.endsWith(".chatgpt2notion.com")}catch{return!1}},A=async e=>{await (0,c.saveAiSaverAuthFromWebsite)({accessToken:String(e.accessToken??""),expiresIn:Number(e.expiresIn??1800),refreshToken:String(e.refreshToken??""),user:u(e.user)?e.user:null})};async function h(e,t,r){try{let{markdown:t,filename:a,folderPath:o}=e;if("string"!=typeof t)throw Error("Markdown must be a string.");let n=(0,m.validateDownloadFolder)(o||"",{allowEmpty:!0});if(!n.isValid){r({success:!1,error:n.error});return}let i={url:`data:text/markdown;charset=utf-8,${encodeURIComponent(t)}`,filename:n.normalizedValue?`${n.normalizedValue}/${a}`:a,saveAs:!1},l=await (0,s.downloadWithBrowser)(i);console.log(`Downloaded: ${a} to ${o||"Downloads"}`),r({success:!0,downloadId:l,filename:a,path:o})}catch(e){console.error("Error in handleMarkdownDownload:",e),r({success:!1,error:e.message})}}async function x(e,t,r){try{let{downloadUrl:t,filename:a,folderPath:o}=e,n=(0,m.validateDownloadFolder)(o||"",{allowEmpty:!0});if(!n.isValid){r({success:!1,error:n.error});return}let i={url:t,filename:n.normalizedValue?`${n.normalizedValue}/${a}`:a,saveAs:!1},l=await (0,s.downloadWithBrowser)(i);console.log(`Downloaded from direct URL: ${a} to ${o||"Downloads"}`),r({success:!0,downloadId:l,filename:a,path:o})}catch(e){console.error("Error in handleDirectUrlDownload:",e),r({success:!1,error:e.message})}}async function b(e,t,r){console.log("[background] handleImageDownload called:",{filename:e.filename,folderPath:e.folderPath});try{let{imageData:t,filename:a,folderPath:o,mimeType:n}=e,i=(0,m.validateDownloadFolder)(o||"",{allowEmpty:!0});if(!i.isValid){r({success:!1,error:i.error});return}let l=new Uint8Array(t),d=`data:${n||"image/png"};base64,${(e=>{let t="";for(let r=0;r<e.length;r+=32768)t+=String.fromCharCode(...e.subarray(r,r+32768));return btoa(t)})(l)}`;console.log("[background] Created data URL for download, size:",l.byteLength);let c=i.normalizedValue?`${i.normalizedValue}/images/${a}`:`images/${a}`;console.log("[background] Download path:",c);let g=await (0,s.downloadWithBrowser)({url:d,filename:c,saveAs:!1});console.log(`[background] Downloaded image: ${a} to ${c}, downloadId: ${g}`),r({success:!0,downloadId:g,filename:a,path:c})}catch(e){console.error("Error in handleImageDownload:",e),r({success:!1,error:e.message})}}let I=e=>chrome.i18n.getMessage(e),w=chrome.i18n,y=w.getUILanguage();console.log("currentLanguage "+y),chrome.runtime.onInstalled.addListener(function(e){"install"===e.reason&&(0,n.default).tabs.create({url:"https://chatgpt2notion.com/docs/chatgpt-to-obsidian/overview/"})}),chrome.runtime.onMessage.addListener(function(e,t,r){if([g,p].includes(e.action)&&!f(t.url??t.origin??""))return r({success:!1,message:"Authentication sender is not allowed."}),!1;if(e.action===g)return A(e).then(()=>{r({success:!0})}).catch(e=>{r({message:e instanceof Error?e.message:"Account authentication could not be saved.",success:!1})}),!0;if(e.action===p)return(0,d.clearAiSaverAccountState)().then(()=>{r({success:!0})}).catch(e=>{r({message:e instanceof Error?e.message:"Account authentication could not be cleared.",success:!1})}),!0;if(e.action,"downloadMarkdown"===e.action)return h(e,t,r),!0;if("downloadFromUrl"===e.action)return x(e,t,r),!0;if("downloadImage"===e.action)return b(e,t,r),!0;if(e.action===i.RUN_CHATGPT_LIBRARY_DOWNLOAD_ACTION)return(0,l.runChatGptLibraryDownload)(e.payload).then(e=>{r(e)}).catch(e=>{r({message:e instanceof Error?e.message:"ChatGPT Library download failed unexpectedly.",success:!1})}),!0;if(e.action===i.CANCEL_CHATGPT_LIBRARY_DOWNLOAD_ACTION)return r((0,l.cancelChatGptLibraryDownload)()),!1;if("AI_EXPORTER_HUB_GET_AISAVER_ACCOUNT"===e.action)return(0,c.getAiSaverAccountSnapshot)().then(e=>{r({...e,success:!0})}).catch(e=>{r({message:e instanceof Error?e.message:"Account state could not be loaded.",success:!1})}),!0;if("AI_EXPORTER_HUB_GET_BULK_EXPORT_ENTITLEMENT"===e.action){let t="string"==typeof e.payload?.platform?e.payload.platform:"chatgpt";return(0,c.getBulkExportEntitlement)(t).then(e=>{r(e)}).catch(e=>{r({canBulkExport:!1,message:e instanceof Error?e.message:"Subscription access could not be checked.",success:!1})}),!0}return"AI_EXPORTER_HUB_DISCONNECT_AISAVER_ACCOUNT"===e.action?((0,c.disconnectAiSaverAccount)().then(()=>{r({success:!0})}).catch(e=>{r({message:e instanceof Error?e.message:"Account could not be disconnected.",success:!1})}),!0):"openOptions"===e.action?((0,n.default).tabs.create({url:chrome.runtime.getURL("options.html")}).then(()=>r({success:!0})).catch(e=>r({success:!1,error:e.message})),!0):(e.action,!1)}),chrome.runtime.onMessageExternal?.addListener((e,t,r)=>{let a=t.url??t.origin??"";if(!f(a)){r({message:"External sender is not allowed.",success:!1});return}return e?.action===p?(d.clearAiSaverAccountState().then(()=>{r({success:!0})}).catch(e=>{r({message:e instanceof Error?e.message:"Account authentication could not be cleared.",success:!1})}),!0):e?.action===g?(A(e).then(()=>{r({success:!0})}).catch(e=>{r({message:e instanceof Error?e.message:"Account authentication could not be saved.",success:!1})}),!0):void 0})},{"./utils/browser-download":"sRimF","./utils/stored-array":"586EU","webextension-polyfill":"5lhhz","./utils/chatgpt-library-actions":"61RI0","./utils/chatgpt-library-download":"6l5W5","./utils/download-folder":"3neIP","./utils/account":"bH1y3","./utils/aisaver-account-api":"5DDiD","@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}],sRimF:[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"downloadWithBrowser",()=>n);var s=e("webextension-polyfill"),o=a.interopDefault(s);async function n(e){return(0,o.default).downloads.download(e)}},{"webextension-polyfill":"5lhhz","@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}],"5lhhz":[function(t,r,a){var s;"undefined"!=typeof globalThis?globalThis:"undefined"!=typeof self&&self,s=function(e){if(!(globalThis.chrome&&globalThis.chrome.runtime&&globalThis.chrome.runtime.id))throw Error("This script should only be loaded in a browser extension.");globalThis.browser&&globalThis.browser.runtime&&globalThis.browser.runtime.id?e.exports=globalThis.browser:e.exports=(e=>{let t={alarms:{clear:{minArgs:0,maxArgs:1},clearAll:{minArgs:0,maxArgs:0},get:{minArgs:0,maxArgs:1},getAll:{minArgs:0,maxArgs:0}},bookmarks:{create:{minArgs:1,maxArgs:1},get:{minArgs:1,maxArgs:1},getChildren:{minArgs:1,maxArgs:1},getRecent:{minArgs:1,maxArgs:1},getSubTree:{minArgs:1,maxArgs:1},getTree:{minArgs:0,maxArgs:0},move:{minArgs:2,maxArgs:2},remove:{minArgs:1,maxArgs:1},removeTree:{minArgs:1,maxArgs:1},search:{minArgs:1,maxArgs:1},update:{minArgs:2,maxArgs:2}},browserAction:{disable:{minArgs:0,maxArgs:1,fallbackToNoCallback:!0},enable:{minArgs:0,maxArgs:1,fallbackToNoCallback:!0},getBadgeBackgroundColor:{minArgs:1,maxArgs:1},getBadgeText:{minArgs:1,maxArgs:1},getPopup:{minArgs:1,maxArgs:1},getTitle:{minArgs:1,maxArgs:1},openPopup:{minArgs:0,maxArgs:0},setBadgeBackgroundColor:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0},setBadgeText:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0},setIcon:{minArgs:1,maxArgs:1},setPopup:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0},setTitle:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0}},browsingData:{remove:{minArgs:2,maxArgs:2},removeCache:{minArgs:1,maxArgs:1},removeCookies:{minArgs:1,maxArgs:1},removeDownloads:{minArgs:1,maxArgs:1},removeFormData:{minArgs:1,maxArgs:1},removeHistory:{minArgs:1,maxArgs:1},removeLocalStorage:{minArgs:1,maxArgs:1},removePasswords:{minArgs:1,maxArgs:1},removePluginData:{minArgs:1,maxArgs:1},settings:{minArgs:0,maxArgs:0}},commands:{getAll:{minArgs:0,maxArgs:0}},contextMenus:{remove:{minArgs:1,maxArgs:1},removeAll:{minArgs:0,maxArgs:0},update:{minArgs:2,maxArgs:2}},cookies:{get:{minArgs:1,maxArgs:1},getAll:{minArgs:1,maxArgs:1},getAllCookieStores:{minArgs:0,maxArgs:0},remove:{minArgs:1,maxArgs:1},set:{minArgs:1,maxArgs:1}},devtools:{inspectedWindow:{eval:{minArgs:1,maxArgs:2,singleCallbackArg:!1}},panels:{create:{minArgs:3,maxArgs:3,singleCallbackArg:!0},elements:{createSidebarPane:{minArgs:1,maxArgs:1}}}},downloads:{cancel:{minArgs:1,maxArgs:1},download:{minArgs:1,maxArgs:1},erase:{minArgs:1,maxArgs:1},getFileIcon:{minArgs:1,maxArgs:2},open:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0},pause:{minArgs:1,maxArgs:1},removeFile:{minArgs:1,maxArgs:1},resume:{minArgs:1,maxArgs:1},search:{minArgs:1,maxArgs:1},show:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0}},extension:{isAllowedFileSchemeAccess:{minArgs:0,maxArgs:0},isAllowedIncognitoAccess:{minArgs:0,maxArgs:0}},history:{addUrl:{minArgs:1,maxArgs:1},deleteAll:{minArgs:0,maxArgs:0},deleteRange:{minArgs:1,maxArgs:1},deleteUrl:{minArgs:1,maxArgs:1},getVisits:{minArgs:1,maxArgs:1},search:{minArgs:1,maxArgs:1}},i18n:{detectLanguage:{minArgs:1,maxArgs:1},getAcceptLanguages:{minArgs:0,maxArgs:0}},identity:{launchWebAuthFlow:{minArgs:1,maxArgs:1}},idle:{queryState:{minArgs:1,maxArgs:1}},management:{get:{minArgs:1,maxArgs:1},getAll:{minArgs:0,maxArgs:0},getSelf:{minArgs:0,maxArgs:0},setEnabled:{minArgs:2,maxArgs:2},uninstallSelf:{minArgs:0,maxArgs:1}},notifications:{clear:{minArgs:1,maxArgs:1},create:{minArgs:1,maxArgs:2},getAll:{minArgs:0,maxArgs:0},getPermissionLevel:{minArgs:0,maxArgs:0},update:{minArgs:2,maxArgs:2}},pageAction:{getPopup:{minArgs:1,maxArgs:1},getTitle:{minArgs:1,maxArgs:1},hide:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0},setIcon:{minArgs:1,maxArgs:1},setPopup:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0},setTitle:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0},show:{minArgs:1,maxArgs:1,fallbackToNoCallback:!0}},permissions:{contains:{minArgs:1,maxArgs:1},getAll:{minArgs:0,maxArgs:0},remove:{minArgs:1,maxArgs:1},request:{minArgs:1,maxArgs:1}},runtime:{getBackgroundPage:{minArgs:0,maxArgs:0},getPlatformInfo:{minArgs:0,maxArgs:0},openOptionsPage:{minArgs:0,maxArgs:0},requestUpdateCheck:{minArgs:0,maxArgs:0},sendMessage:{minArgs:1,maxArgs:3},sendNativeMessage:{minArgs:2,maxArgs:2},setUninstallURL:{minArgs:1,maxArgs:1}},sessions:{getDevices:{minArgs:0,maxArgs:1},getRecentlyClosed:{minArgs:0,maxArgs:1},restore:{minArgs:0,maxArgs:1}},storage:{local:{clear:{minArgs:0,maxArgs:0},get:{minArgs:0,maxArgs:1},getBytesInUse:{minArgs:0,maxArgs:1},remove:{minArgs:1,maxArgs:1},set:{minArgs:1,maxArgs:1}},managed:{get:{minArgs:0,maxArgs:1},getBytesInUse:{minArgs:0,maxArgs:1}},sync:{clear:{minArgs:0,maxArgs:0},get:{minArgs:0,maxArgs:1},getBytesInUse:{minArgs:0,maxArgs:1},remove:{minArgs:1,maxArgs:1},set:{minArgs:1,maxArgs:1}}},tabs:{captureVisibleTab:{minArgs:0,maxArgs:2},create:{minArgs:1,maxArgs:1},detectLanguage:{minArgs:0,maxArgs:1},discard:{minArgs:0,maxArgs:1},duplicate:{minArgs:1,maxArgs:1},executeScript:{minArgs:1,maxArgs:2},get:{minArgs:1,maxArgs:1},getCurrent:{minArgs:0,maxArgs:0},getZoom:{minArgs:0,maxArgs:1},getZoomSettings:{minArgs:0,maxArgs:1},goBack:{minArgs:0,maxArgs:1},goForward:{minArgs:0,maxArgs:1},highlight:{minArgs:1,maxArgs:1},insertCSS:{minArgs:1,maxArgs:2},move:{minArgs:2,maxArgs:2},query:{minArgs:1,maxArgs:1},reload:{minArgs:0,maxArgs:2},remove:{minArgs:1,maxArgs:1},removeCSS:{minArgs:1,maxArgs:2},sendMessage:{minArgs:2,maxArgs:3},setZoom:{minArgs:1,maxArgs:2},setZoomSettings:{minArgs:1,maxArgs:2},update:{minArgs:1,maxArgs:2}},topSites:{get:{minArgs:0,maxArgs:0}},webNavigation:{getAllFrames:{minArgs:1,maxArgs:1},getFrame:{minArgs:1,maxArgs:1}},webRequest:{handlerBehaviorChanged:{minArgs:0,maxArgs:0}},windows:{create:{minArgs:0,maxArgs:1},get:{minArgs:1,maxArgs:2},getAll:{minArgs:0,maxArgs:1},getCurrent:{minArgs:0,maxArgs:1},getLastFocused:{minArgs:0,maxArgs:1},remove:{minArgs:1,maxArgs:1},update:{minArgs:2,maxArgs:2}}};if(0===Object.keys(t).length)throw Error("api-metadata.json has not been included in browser-polyfill");class r extends WeakMap{constructor(e,t){super(t),this.createItem=e}get(e){return this.has(e)||this.set(e,this.createItem(e)),super.get(e)}}let a=e=>e&&"object"==typeof e&&"function"==typeof e.then,s=(t,r)=>(...a)=>{e.runtime.lastError?t.reject(Error(e.runtime.lastError.message)):r.singleCallbackArg||a.length<=1&&!1!==r.singleCallbackArg?t.resolve(a[0]):t.resolve(a)},o=e=>1==e?"argument":"arguments",n=(e,t)=>function(r,...a){if(a.length<t.minArgs)throw Error(`Expected at least ${t.minArgs} ${o(t.minArgs)} for ${e}(), got ${a.length}`);if(a.length>t.maxArgs)throw Error(`Expected at most ${t.maxArgs} ${o(t.maxArgs)} for ${e}(), got ${a.length}`);return new Promise((o,n)=>{if(t.fallbackToNoCallback)try{r[e](...a,s({resolve:o,reject:n},t))}catch(s){console.warn(`${e} API method doesn't seem to support the callback parameter, falling back to call it without a callback: `,s),r[e](...a),t.fallbackToNoCallback=!1,t.noCallback=!0,o()}else t.noCallback?(r[e](...a),o()):r[e](...a,s({resolve:o,reject:n},t))})},i=(e,t,r)=>new Proxy(t,{apply:(t,a,s)=>r.call(a,e,...s)}),l=Function.call.bind(Object.prototype.hasOwnProperty),m=(e,t={},r={})=>{let a=Object.create(null),s=Object.create(e);return new Proxy(s,{has:(t,r)=>r in e||r in a,get(s,o,d){if(o in a)return a[o];if(!(o in e))return;let c=e[o];if("function"==typeof c){if("function"==typeof t[o])c=i(e,e[o],t[o]);else if(l(r,o)){let t=n(o,r[o]);c=i(e,e[o],t)}else c=c.bind(e)}else if("object"==typeof c&&null!==c&&(l(t,o)||l(r,o)))c=m(c,t[o],r[o]);else{if(!l(r,"*"))return Object.defineProperty(a,o,{configurable:!0,enumerable:!0,get:()=>e[o],set(t){e[o]=t}}),c;c=m(c,t[o],r["*"])}return a[o]=c,c},set:(t,r,s,o)=>(r in a?a[r]=s:e[r]=s,!0),defineProperty:(e,t,r)=>Reflect.defineProperty(a,t,r),deleteProperty:(e,t)=>Reflect.deleteProperty(a,t)})},d=e=>({addListener(t,r,...a){t.addListener(e.get(r),...a)},hasListener:(t,r)=>t.hasListener(e.get(r)),removeListener(t,r){t.removeListener(e.get(r))}}),c=new r(e=>"function"!=typeof e?e:function(t){let r=m(t,{},{getContent:{minArgs:0,maxArgs:0}});e(r)}),g=new r(e=>"function"!=typeof e?e:function(t,r,s){let o,n,i=!1,l=new Promise(e=>{o=function(t){i=!0,e(t)}});try{n=e(t,r,o)}catch(e){n=Promise.reject(e)}let m=!0!==n&&a(n);return(!0===n||!!m||!!i)&&((e=>{e.then(e=>{s(e)},e=>{s({__mozWebExtensionPolyfillReject__:!0,message:e&&(e instanceof Error||"string"==typeof e.message)?e.message:"An unexpected error occurred"})}).catch(e=>{console.error("Failed to send onMessage rejected reply",e)})})(m?n:l),!0)}),p=({reject:t,resolve:r},a)=>{e.runtime.lastError?"The message port closed before a response was received."===e.runtime.lastError.message?r():t(Error(e.runtime.lastError.message)):a&&a.__mozWebExtensionPolyfillReject__?t(Error(a.message)):r(a)},u=(e,t,r,...a)=>{if(a.length<t.minArgs)throw Error(`Expected at least ${t.minArgs} ${o(t.minArgs)} for ${e}(), got ${a.length}`);if(a.length>t.maxArgs)throw Error(`Expected at most ${t.maxArgs} ${o(t.maxArgs)} for ${e}(), got ${a.length}`);return new Promise((e,t)=>{let s=p.bind(null,{resolve:e,reject:t});a.push(s),r.sendMessage(...a)})},f={devtools:{network:{onRequestFinished:d(c)}},runtime:{onMessage:d(g),onMessageExternal:d(g),sendMessage:u.bind(null,"sendMessage",{minArgs:1,maxArgs:3})},tabs:{sendMessage:u.bind(null,"sendMessage",{minArgs:2,maxArgs:3})}},A={clear:{minArgs:1,maxArgs:1},get:{minArgs:1,maxArgs:1},set:{minArgs:1,maxArgs:1}};return t.privacy={network:{"*":A},services:{"*":A},websites:{"*":A}},m(e,f,t)})(chrome)},"function"==typeof e&&e.amd?e("webextension-polyfill",["module"],s):s(r)},{}],hbR2Q:[function(e,t,r){r.interopDefault=function(e){return e&&e.__esModule?e:{default:e}},r.defineInteropFlag=function(e){Object.defineProperty(e,"__esModule",{value:!0})},r.exportAll=function(e,t){return Object.keys(e).forEach(function(r){"default"===r||"__esModule"===r||t.hasOwnProperty(r)||Object.defineProperty(t,r,{enumerable:!0,get:function(){return e[r]}})}),t},r.export=function(e,t,r){Object.defineProperty(e,t,{enumerable:!0,get:r})}},{}],"586EU":[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"storedArray",()=>s);let s=e=>Array.isArray(e)?e:[]},{"@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}],"61RI0":[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"CHATGPT_LIBRARY_PAGE_ACTION",()=>s),a.export(r,"CHATGPT_IMAGE_LIBRARY_PAGE_ACTION",()=>o),a.export(r,"CHATGPT_LIBRARY_DOWNLOAD_URL_ACTION",()=>n),a.export(r,"DOWNLOAD_AUTHENTICATED_FILE_ACTION",()=>i),a.export(r,"RUN_CHATGPT_LIBRARY_DOWNLOAD_ACTION",()=>l),a.export(r,"CANCEL_CHATGPT_LIBRARY_DOWNLOAD_ACTION",()=>m),a.export(r,"DOWNLOAD_PROGRESS_ACTION",()=>d);let s="C2O_GET_CHATGPT_LIBRARY_PAGE",o="C2O_GET_CHATGPT_IMAGE_LIBRARY_PAGE",n="C2O_GET_CHATGPT_LIBRARY_DOWNLOAD_URL",i="C2O_DOWNLOAD_AUTHENTICATED_FILE",l="C2O_RUN_CHATGPT_LIBRARY_DOWNLOAD",m="C2O_CANCEL_CHATGPT_LIBRARY_DOWNLOAD",d="C2O_CHATGPT_LIBRARY_DOWNLOAD_PROGRESS"},{"@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}],"6l5W5":[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"runChatGptLibraryDownload",()=>K),a.export(r,"cancelChatGptLibraryDownload",()=>Q);var s=e("./browser-download"),o=e("webextension-polyfill"),n=a.interopDefault(o),i=e("./chatgpt-library-actions"),l=e("./chatgpt-library-index"),m=e("./chatgpt-library-storage"),d=e("./download-folder");let c=new Set,g=new Set,p=new TextEncoder,u=e=>"images"===e?{defaultDirectory:"obsidian/chatgpt-images",exportTitle:"ChatGPT Images Export",filePlural:"Images",itemPlural:"ChatGPT Images"}:{defaultDirectory:"obsidian/chatgpt-library",exportTitle:"ChatGPT Library Export",filePlural:"Library files",itemPlural:"ChatGPT Library files"},f=(e,t)=>{let r=(0,d.validateDownloadFolder)(e||t,{allowEmpty:!1});return r.isValid?r.normalizedValue:t},A=e=>{let t=e.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\ufeff]/g,"").replace(/[<>:"/\\|?*]/g," ").replace(/\s+/g," ").trim();return t.slice(0,180)||"chatgpt-library-file"},h=(e,t)=>{if(!t.has(e))return t.add(e),e;let r=e.lastIndexOf("."),a=r>0?e.slice(0,r):e,s=r>0?e.slice(r):"";for(let e=2;e<1e4;e+=1){let r=`${a} (${e})${s}`;if(!t.has(r))return t.add(r),r}let o=`${a}-${crypto.randomUUID()}${s}`;return t.add(o),o},x=async({filename:e,url:t})=>await (0,s.downloadWithBrowser)({conflictAction:"uniquify",filename:e,saveAs:!1,url:t}),b=e=>{let t="",r=new Uint8Array(e);for(let e=0;e<r.length;e+=32768){let a=r.subarray(e,e+32768);t+=String.fromCharCode(...a)}return btoa(t)},I=(e,t)=>`data:${t};base64,${b(e.buffer)}`,w=(e,t)=>`data:${t};charset=utf-8,${encodeURIComponent(e)}`,y=e=>{let t=e.indexOf(",");if(t<0)throw Error("Downloaded file data is not a valid data URL.");let r=e.slice(0,t),a=e.slice(t+1);if(r.includes(";base64")){let e=atob(a),t=new Uint8Array(e.length);for(let r=0;r<e.length;r+=1)t[r]=e.charCodeAt(r);return t}return p.encode(decodeURIComponent(a))},T=(()=>{let e=new Uint32Array(256);for(let t=0;t<256;t+=1){let r=t;for(let e=0;e<8;e+=1)r=1&r?3988292384^r>>>1:r>>>1;e[t]=r>>>0}return e})(),v=e=>{let t=4294967295;for(let r of e)t=T[(t^r)&255]^t>>>8;return(4294967295^t)>>>0},k=(e,t,r)=>{e[t]=255&r,e[t+1]=r>>>8&255},C=(e,t,r)=>{e[t]=255&r,e[t+1]=r>>>8&255,e[t+2]=r>>>16&255,e[t+3]=r>>>24&255},E=(e=new Date)=>{let t=Math.max(1980,e.getFullYear()),r=e.getHours()<<11|e.getMinutes()<<5|e.getSeconds()>>1,a=t-1980<<9|e.getMonth()+1<<5|e.getDate();return{dosDate:a,dosTime:r}},_=e=>{let t=[],r=[],a=0,{dosDate:s,dosTime:o}=E();for(let n of e){let e=p.encode(n.name),i=v(n.bytes),l=new Uint8Array(30+e.length);C(l,0,67324752),k(l,4,20),k(l,6,0),k(l,8,0),k(l,10,o),k(l,12,s),C(l,14,i),C(l,18,n.bytes.length),C(l,22,n.bytes.length),k(l,26,e.length),k(l,28,0),l.set(e,30),t.push(l,n.bytes);let m=new Uint8Array(46+e.length);C(m,0,33639248),k(m,4,20),k(m,6,20),k(m,8,0),k(m,10,0),k(m,12,o),k(m,14,s),C(m,16,i),C(m,20,n.bytes.length),C(m,24,n.bytes.length),k(m,28,e.length),k(m,30,0),k(m,32,0),k(m,34,0),k(m,36,0),C(m,38,0),C(m,42,a),m.set(e,46),r.push(m),a+=l.length+n.bytes.length}let n=r.reduce((e,t)=>e+t.length,0),i=new Uint8Array(22);C(i,0,101010256),k(i,4,0),k(i,6,0),k(i,8,e.length),k(i,10,e.length),C(i,12,n),C(i,16,a),k(i,20,0);let l=a+n+i.length,m=new Uint8Array(l),d=0;for(let e of[...t,...r,i])m.set(e,d),d+=e.length;return I(m,"application/zip")},L=({exportedAt:e,files:t,mode:r,title:a})=>{let s=[];return t.length&&((0,l.shouldGenerateMarkdownIndex)(r)&&s.push({content:(0,l.buildChatGptLibraryMarkdownIndex)({exportedAt:e,files:t,title:a}),mimeType:"text/markdown",name:l.CHATGPT_LIBRARY_INDEX_MARKDOWN_NAME}),(0,l.shouldGenerateHtmlIndex)(r)&&s.push({content:(0,l.buildChatGptLibraryHtmlIndex)({exportedAt:e,files:t,title:a}),mimeType:"text/html",name:l.CHATGPT_LIBRARY_INDEX_HTML_NAME})),s},N=async({exportedAt:e,files:t,folder:r,mode:a,title:s})=>{let o=L({exportedAt:e,files:t,mode:a,title:s});for(let e of o)await x({filename:`${r}/${e.name}`,url:w(e.content,e.mimeType)});return o.length},D=e=>e>0?` and ${e} index file${1===e?"":"s"}`:"",S=e=>"image"===e.category?"images":"files",P=({fileName:e,item:t,usedNamesByDirectory:r})=>{let a=S(t),s=r.get(a)??new Set;return r.set(a,s),`${a}/${h(e,s)}`},R=e=>{if(g.has(e))throw Error("ChatGPT Library download cancelled.")},O=e=>{try{chrome.runtime.sendMessage({action:i.DOWNLOAD_PROGRESS_ACTION,payload:e},()=>void chrome.runtime.lastError)}catch{}},$=async e=>{let t=1e3+Math.floor(1e3*Math.random());await new Promise(e=>setTimeout(e,t)),R(e)},U=async e=>await new Promise(t=>{let r=(0,m.getDownloadedLibraryFileIdsKey)(e);chrome.storage.local.get(r,e=>{t((0,m.createDownloadedLibraryFileIdSet)(e[r]))})}),B=async(e,t)=>await new Promise(r=>{let a=(0,m.getDownloadedLibraryFileIdsKey)(e);chrome.storage.local.set({[a]:Array.from(t)},()=>r())}),F=async(e,t,r)=>{for(let r of t)e.add(r.fileId);await B(r,e)},j=e=>({completedDocuments:0,completedImages:0,completedItems:0,failedItems:0,skippedItems:0,totalItems:e}),M=(e,t)=>{e.completedItems+=1,"image"===t.category?e.completedImages+=1:e.completedDocuments+=1},G=e=>"number"==typeof e.maxSuccessfulItems&&Number.isFinite(e.maxSuccessfulItems)&&e.maxSuccessfulItems>=0?Math.floor(e.maxSuccessfulItems):null,z=(e,t)=>"number"==typeof t&&e.completedItems>=t,H=(e,t=u("library"))=>e>0?`Downloaded ${e} ${t.filePlural}. Free users can export up to 10 ${t.itemPlural}. Subscribe and activate your subscription to export all items.`:`Free users can export up to 10 ${t.itemPlural}. Subscribe and activate your subscription to export all items.`,W=async e=>await new Promise(t=>{let r=setTimeout(()=>t(!1),1e3);chrome.tabs.sendMessage(e,{action:"C2O_PING"},e=>{if(clearTimeout(r),chrome.runtime.lastError){t(!1);return}t(!!e?.ok)})}),V=async e=>{if("number"==typeof e&&await W(e))return e;let t=await (0,n.default).tabs.query({url:["https://chatgpt.com/*","https://chat.openai.com/*"]});for(let e of t)if("number"==typeof e.id&&await W(e.id))return e.id;throw Error("Open a ChatGPT tab before downloading files.")},q=async({item:e,tabId:t})=>{if(e.directDownloadUrl)return{downloadUrl:e.directDownloadUrl,fileName:e.fileName,mimeType:e.mimeType,ok:!0};let r=await (0,n.default).tabs.sendMessage(t,{action:i.CHATGPT_LIBRARY_DOWNLOAD_URL_ACTION,fileId:e.fileId,originationThreadId:e.originationThreadId});if(!r?.ok||!r.downloadUrl)throw Error(r?.error||`Download URL could not be resolved for ${e.fileName}.`);return r},Y=async({item:e,tabId:t})=>{let r=await q({item:e,tabId:t}),a=await (0,n.default).tabs.sendMessage(t,{action:i.DOWNLOAD_AUTHENTICATED_FILE_ACTION,url:r.downloadUrl});if(!a?.ok||!a.dataUrl)throw Error(a?.error||`File data could not be downloaded for ${e.fileName}.`);return{dataUrl:a.dataUrl,fileName:A(r.fileName||e.fileName),mimeType:a.mimeType||r.mimeType||e.mimeType}},K=async e=>{let t=e.jobId||crypto.randomUUID(),r=u(e.sourceKind),a=f(e.directory,r.defaultDirectory),s=e.indexMode??"markdown-html",o=new Date,n=await V(e.sourceTabId),i=j(e.items.length),l=G(e);if(!e.items.length)return{message:`Select at least one ${r.itemPlural} item before downloading.`,success:!1};c.add(t);try{let m=await U(e.sourceKind);if(O({completedItems:i.completedItems,currentIndex:0,failedItems:i.failedItems,jobId:t,phase:"preparing",skippedItems:i.skippedItems,totalItems:i.totalItems}),"zip"===e.mode){let d=[],c=new Map;for(let[r,a]of e.items.entries()){if(R(t),z(i,l))break;let s=r+1;if(e.skipDownloaded&&m.has(a.fileId)){i.skippedItems+=1,O({completedItems:i.completedItems,currentFileName:a.fileName,currentIndex:s,failedItems:i.failedItems,jobId:t,phase:"skipping",skippedItems:i.skippedItems,totalItems:i.totalItems});continue}O({completedItems:i.completedItems,currentFileName:a.fileName,currentIndex:s,failedItems:i.failedItems,jobId:t,phase:"waiting",skippedItems:i.skippedItems,totalItems:i.totalItems}),await $(t);try{O({completedItems:i.completedItems,currentFileName:a.fileName,currentIndex:s,failedItems:i.failedItems,jobId:t,phase:"downloading",skippedItems:i.skippedItems,totalItems:i.totalItems});let e=await Y({item:a,tabId:n});R(t);let r=P({fileName:e.fileName,item:a,usedNamesByDirectory:c});if(d.push({bytes:y(e.dataUrl),item:a,name:r}),M(i,a),O({completedItems:i.completedItems,currentFileName:a.fileName,currentIndex:s,failedItems:i.failedItems,jobId:t,phase:"downloading",skippedItems:i.skippedItems,totalItems:i.totalItems}),z(i,l))break}catch(e){console.warn("[ChatGPT2Obsidian][library] ZIP item failed.",{error:e instanceof Error?e.message:String(e),fileId:a.fileId,fileName:a.fileName}),i.failedItems+=1,O({completedItems:i.completedItems,currentFileName:a.fileName,currentIndex:s,failedItems:i.failedItems,jobId:t,phase:"failed",skippedItems:i.skippedItems,totalItems:i.totalItems})}}R(t);let g=z(i,l);if(!d.length){let e=i.skippedItems>0&&0===i.failedItems;return{completedCount:i.completedItems,failedCount:i.failedItems,message:e?`Skipped ${i.skippedItems} previously downloaded ${r.filePlural}. Nothing new downloaded.`:g?H(i.completedItems,r):`No ${r.filePlural} could be added to the ZIP archive.`,summary:i,success:e&&!g,upgradeRequired:g}}O({completedItems:i.completedItems,currentIndex:i.totalItems,failedItems:i.failedItems,jobId:t,phase:"packaging",skippedItems:i.skippedItems,totalItems:i.totalItems});let u=`chatgpt-library-${new Date().toISOString().slice(0,10)}.zip`,f=`${a}/${u}`,A=d.map(({item:e,name:t})=>({fileName:t,item:e})),h=L({exportedAt:o,files:A,mode:s,title:r.exportTitle}),b=d.map(({bytes:e,name:t})=>({bytes:e,name:t}));for(let e of h)b.push({bytes:p.encode(e.content),name:e.name});return O({completedItems:i.completedItems,currentIndex:i.totalItems,failedItems:i.failedItems,jobId:t,phase:"saving",skippedItems:i.skippedItems,totalItems:i.totalItems}),await x({filename:f,url:_(b)}),await F(m,d.map(e=>e.item),e.sourceKind),O({completedItems:i.completedItems,currentIndex:i.totalItems,failedItems:i.failedItems,jobId:t,phase:"complete",skippedItems:i.skippedItems,totalItems:i.totalItems}),{completedCount:i.completedItems,failedCount:i.failedItems,fileName:f,message:g?H(i.completedItems,r):i.failedItems>0?`Downloaded ZIP with ${i.completedItems} files${D(h.length)}. ${i.failedItems} files failed.`:`Downloaded ZIP with ${i.completedItems} files${D(h.length)}.`,summary:i,success:i.completedItems>0&&0===i.failedItems&&!g,upgradeRequired:g}}let d=[],c=new Map;for(let[r,s]of e.items.entries()){if(R(t),z(i,l))break;let o=r+1;if(e.skipDownloaded&&m.has(s.fileId)){i.skippedItems+=1,O({completedItems:i.completedItems,currentFileName:s.fileName,currentIndex:o,failedItems:i.failedItems,jobId:t,phase:"skipping",skippedItems:i.skippedItems,totalItems:i.totalItems});continue}O({completedItems:i.completedItems,currentFileName:s.fileName,currentIndex:o,failedItems:i.failedItems,jobId:t,phase:"waiting",skippedItems:i.skippedItems,totalItems:i.totalItems}),await $(t);try{O({completedItems:i.completedItems,currentFileName:s.fileName,currentIndex:o,failedItems:i.failedItems,jobId:t,phase:"downloading",skippedItems:i.skippedItems,totalItems:i.totalItems});let r=await Y({item:s,tabId:n}),g=P({fileName:r.fileName,item:s,usedNamesByDirectory:c});if(R(t),await x({filename:`${a}/${g}`,url:r.dataUrl}),d.push({fileName:g,item:s}),M(i,s),await F(m,[s],e.sourceKind),O({completedItems:i.completedItems,currentFileName:s.fileName,currentIndex:o,failedItems:i.failedItems,jobId:t,phase:"downloading",skippedItems:i.skippedItems,totalItems:i.totalItems}),z(i,l))break}catch(e){console.warn("[ChatGPT2Obsidian][library] Individual item failed.",{error:e instanceof Error?e.message:String(e),fileId:s.fileId,fileName:s.fileName}),i.failedItems+=1,O({completedItems:i.completedItems,currentFileName:s.fileName,currentIndex:o,failedItems:i.failedItems,jobId:t,phase:"failed",skippedItems:i.skippedItems,totalItems:i.totalItems})}}O({completedItems:i.completedItems,currentIndex:i.totalItems,failedItems:i.failedItems,jobId:t,phase:"saving",skippedItems:i.skippedItems,totalItems:i.totalItems});let g=await N({exportedAt:o,files:d,folder:a,mode:s,title:r.exportTitle}),u=z(i,l);return O({completedItems:i.completedItems,currentIndex:i.totalItems,failedItems:i.failedItems,jobId:t,phase:"complete",skippedItems:i.skippedItems,totalItems:i.totalItems}),{completedCount:i.completedItems,failedCount:i.failedItems,message:u?H(i.completedItems,r):i.failedItems>0?`Downloaded ${i.completedItems} ${r.filePlural}${D(g)}. ${i.failedItems} files failed.`:i.completedItems>0?`Downloaded ${i.completedItems} ${r.filePlural}${D(g)}.`:`Skipped ${i.skippedItems} previously downloaded ${r.filePlural}. Nothing new downloaded.`,summary:i,success:(i.completedItems>0||i.skippedItems>0)&&0===i.failedItems&&!u,upgradeRequired:u}}catch(e){return{completedCount:i.completedItems,failedCount:i.failedItems,message:e instanceof Error?e.message:"ChatGPT Library download failed unexpectedly.",summary:i,success:!1}}finally{c.delete(t),g.delete(t)}},Q=()=>{for(let e of c)g.add(e);return{message:c.size?"ChatGPT Library download cancellation requested.":"No active ChatGPT Library download is running.",success:!0}}},{"./browser-download":"sRimF","webextension-polyfill":"5lhhz","./chatgpt-library-actions":"61RI0","./chatgpt-library-index":"gc1q7","./chatgpt-library-storage":"2efTm","./download-folder":"3neIP","@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}],gc1q7:[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"CHATGPT_LIBRARY_INDEX_MARKDOWN_NAME",()=>s),a.export(r,"CHATGPT_LIBRARY_INDEX_HTML_NAME",()=>o),a.export(r,"shouldGenerateMarkdownIndex",()=>c),a.export(r,"shouldGenerateHtmlIndex",()=>g),a.export(r,"buildChatGptLibraryMarkdownIndex",()=>p),a.export(r,"buildChatGptLibraryHtmlIndex",()=>u);let s="ChatGPT Library Index.md",o="ChatGPT Library Index.html",n=e=>!e||e<=0?"Unknown":e>=1048576?`${(e/1024/1024).toFixed(1)} MB`:`${Math.max(1,Math.round(e/1024))} KB`,i=e=>{if(!e)return"Unknown";let t=new Date(e);return Number.isNaN(t.getTime())?"Unknown":t.toLocaleDateString("en-US",{day:"numeric",month:"short",year:"numeric"})},l=e=>e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"),m=e=>`./${e.split("/").map(e=>encodeURIComponent(e).replace(/%20/g," ")).join("/")}`,d=e=>e.map(({fileName:e,item:t})=>({category:t.category,extension:t.extension,fileId:t.fileId,fileName:e,label:t.fileName,href:m(e),mimeType:t.mimeType,modified:i(t.updatedAt),rawModified:t.updatedAt??"",size:n(t.sizeBytes),sizeBytes:t.sizeBytes,state:t.state})),c=e=>"markdown-html"===e,g=e=>"markdown-html"===e||"html-only"===e,p=({exportedAt:e,files:t,title:r="ChatGPT Library Export"})=>{let a=t.filter(e=>"image"===e.item.category).length,i=t.length-a,l=t.reduce((e,t)=>e+t.item.sizeBytes,0),m=["---","cssclasses:","  - chatgpt-library-gallery","---","",`# ${r} Summary`,"","## Summary","",`- Exported: ${e.toLocaleString("en-US")}`,`- Total files: ${t.length}`,`- Images: ${a}`,`- Documents: ${i}`,`- Total size: ${n(l)}`,"- Image folder: `images/`","- File folder: `files/`",`- HTML preview: [[${o}|Open browser preview]]`,"","## Directory Layout","","```text","./","|-- images/","|-- files/",`|-- ${s}`,`-- ${o}`,"```","","## Preview","","Use the HTML preview for a searchable grid/list view, or browse the `images/` and `files/` folders directly in Obsidian."];return`${m.join("\n")}
`},u=({exportedAt:e,files:t,title:r="ChatGPT Library Export"})=>{let a=d(t),s=a.filter(e=>"image"===e.category).length,o=a.length-s,i=t.reduce((e,t)=>e+t.item.sizeBytes,0),m=JSON.stringify(a).replace(/</g,"\\u003c");return`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${l(r)}</title>
  <style>
    :root {
      color-scheme: light;
      --bg: #f8fafc;
      --card: #ffffff;
      --line: #e2e8f0;
      --muted: #64748b;
      --text: #0f172a;
      --primary: #2563eb;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    main {
      width: min(1180px, calc(100% - 32px));
      margin: 0 auto;
      padding: 28px 0 40px;
    }
    header { display: grid; gap: 16px; margin-bottom: 18px; }
    h1 { margin: 0; font-size: clamp(24px, 4vw, 36px); letter-spacing: 0; }
    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
    }
    .metric, .toolbar, .card, .table-wrap {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 8px;
    }
    .metric { padding: 14px; }
    .metric span {
      display: block;
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .metric strong { display: block; margin-top: 4px; font-size: 22px; }
    .toolbar {
      display: grid;
      gap: 10px;
      margin: 18px 0;
      padding: 12px;
    }
    @media (min-width: 760px) {
      .toolbar { grid-template-columns: 1fr auto auto auto; align-items: center; }
    }
    input, select, button {
      min-height: 40px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
      color: var(--text);
      font: inherit;
      padding: 0 12px;
    }
    button { cursor: pointer; font-weight: 700; }
    button.active { background: var(--primary); border-color: var(--primary); color: #fff; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: 14px;
    }
    .card {
      display: grid;
      overflow: hidden;
      color: inherit;
      text-decoration: none;
      width: 100%;
      padding: 0;
      text-align: left;
    }
    .card-button { cursor: zoom-in; }
    .thumb {
      display: grid;
      place-items: center;
      aspect-ratio: 4 / 3;
      background: #e2e8f0;
      color: var(--muted);
      font-weight: 800;
    }
    .thumb img { width: 100%; height: 100%; object-fit: cover; }
    .meta { display: grid; gap: 4px; padding: 12px; }
    .name { overflow-wrap: anywhere; font-weight: 700; }
    .muted { color: var(--muted); font-size: 12px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-bottom: 1px solid var(--line); padding: 10px; text-align: left; vertical-align: top; }
    th { color: var(--muted); font-size: 12px; text-transform: uppercase; }
    td a { color: var(--primary); font-weight: 700; text-decoration: none; }
    .hidden { display: none !important; }
    dialog {
      width: min(960px, calc(100% - 24px));
      border: 0;
      border-radius: 8px;
      padding: 0;
      background: #111827;
    }
    dialog::backdrop { background: rgba(15, 23, 42, 0.72); }
    .lightbox-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      color: #fff;
    }
    .lightbox-header button { min-height: 34px; }
    .lightbox-body {
      display: grid;
      place-items: center;
      min-height: 220px;
      max-height: 78vh;
      overflow: auto;
      padding: 0 12px 12px;
    }
    .lightbox-body img { max-width: 100%; max-height: 76vh; border-radius: 8px; }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${l(r)}</h1>
      <div class="summary">
        <div class="metric"><span>Exported</span><strong>${l(e.toLocaleString("en-US"))}</strong></div>
        <div class="metric"><span>Total</span><strong>${a.length}</strong></div>
        <div class="metric"><span>Images</span><strong>${s}</strong></div>
        <div class="metric"><span>Files</span><strong>${o}</strong></div>
        <div class="metric"><span>Size</span><strong>${n(i)}</strong></div>
      </div>
    </header>

    <div class="toolbar">
      <input id="search" type="search" placeholder="Search filenames..." />
      <select id="category">
        <option value="all">All</option>
        <option value="image">Images</option>
        <option value="file">Files</option>
      </select>
      <button id="gridButton" class="active" type="button">Grid</button>
      <button id="tableButton" type="button">Table</button>
    </div>

    <section id="grid" class="grid"></section>
    <section id="table" class="table-wrap hidden"></section>
  </main>

  <dialog id="lightbox">
    <div class="lightbox-header">
      <strong id="lightboxTitle"></strong>
      <button id="lightboxClose" type="button">Close</button>
    </div>
    <div class="lightbox-body" id="lightboxBody"></div>
  </dialog>

  <script>
    const rows = ${m};
    let view = "grid";
    const search = document.getElementById("search");
    const category = document.getElementById("category");
    const grid = document.getElementById("grid");
    const table = document.getElementById("table");
    const gridButton = document.getElementById("gridButton");
    const tableButton = document.getElementById("tableButton");
    const lightbox = document.getElementById("lightbox");
    const lightboxTitle = document.getElementById("lightboxTitle");
    const lightboxBody = document.getElementById("lightboxBody");
    const lightboxClose = document.getElementById("lightboxClose");

    const escapeText = (value) => String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

    const filteredRows = () => {
      const query = search.value.trim().toLowerCase();
      const selectedCategory = category.value;
      return rows.filter((row) => {
        if (selectedCategory !== "all" && row.category !== selectedCategory) return false;
        return !query || row.label.toLowerCase().includes(query);
      });
    };

    const openLightbox = (row) => {
      lightboxTitle.textContent = row.label;
      lightboxBody.innerHTML = '<img src="' + escapeText(row.href) + '" alt="' + escapeText(row.label) + '" />';
      lightbox.showModal();
    };

    const renderGrid = (items) => {
      grid.innerHTML = items.map((row, index) => {
        const thumb = row.category === "image"
          ? '<img src="' + escapeText(row.href) + '" alt="' + escapeText(row.label) + '" loading="lazy" />'
          : escapeText(row.extension || "FILE");
        const tag = row.category === "image" ? "button" : "a";
        const attrs = row.category === "image"
          ? 'type="button" class="card card-button" data-index="' + index + '"'
          : 'class="card" href="' + escapeText(row.href) + '"';
        return '<' + tag + ' ' + attrs + '>' +
          '<div class="thumb">' + thumb + '</div>' +
          '<div class="meta"><div class="name">' + escapeText(row.label) + '</div>' +
          '<div class="muted">' + escapeText(row.modified) + ' - ' + escapeText(row.size) + '</div></div>' +
          '</' + tag + '>';
      }).join("");
      grid.querySelectorAll(".card-button").forEach((button) => {
        button.addEventListener("click", () => {
          openLightbox(items[Number(button.dataset.index)]);
        });
      });
    };

    const renderTable = (items) => {
      table.innerHTML = '<table><thead><tr><th>Name</th><th>Type</th><th>Modified</th><th>Size</th><th>State</th></tr></thead><tbody>' +
        items.map((row) => '<tr><td><a href="' + escapeText(row.href) + '">' + escapeText(row.label) +
          '</a><div class="muted">' + escapeText(row.fileId) + '</div></td><td>' + escapeText(row.category) +
          '</td><td>' + escapeText(row.modified) + '</td><td>' + escapeText(row.size) +
          '</td><td>' + escapeText(row.state) + '</td></tr>').join("") +
        '</tbody></table>';
    };

    const render = () => {
      const items = filteredRows();
      renderGrid(items);
      renderTable(items);
      grid.classList.toggle("hidden", view !== "grid");
      table.classList.toggle("hidden", view !== "table");
      gridButton.classList.toggle("active", view === "grid");
      tableButton.classList.toggle("active", view === "table");
    };

    search.addEventListener("input", render);
    category.addEventListener("change", render);
    gridButton.addEventListener("click", () => { view = "grid"; render(); });
    tableButton.addEventListener("click", () => { view = "table"; render(); });
    lightboxClose.addEventListener("click", () => lightbox.close());
    render();
  </script>
</body>
</html>`}},{"@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}],"2efTm":[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"DOWNLOADED_LIBRARY_FILE_IDS_KEY",()=>s),a.export(r,"DOWNLOADED_IMAGE_LIBRARY_FILE_IDS_KEY",()=>o),a.export(r,"getDownloadedLibraryFileIdsKey",()=>n),a.export(r,"createDownloadedLibraryFileIdSet",()=>i);let s="chatgpt-library-downloaded-file-ids",o="chatgpt-image-library-downloaded-file-ids",n=e=>"images"===e?o:s,i=e=>new Set(Array.isArray(e)?e.map(e=>"string"==typeof e?e.trim():"").filter(Boolean):[])},{"@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}],"3neIP":[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"DEFAULT_DOWNLOAD_FOLDER",()=>s),a.export(r,"normalizeDownloadFolder",()=>l),a.export(r,"sanitizeDownloadFolderSegment",()=>m),a.export(r,"validateDownloadFolder",()=>d),a.export(r,"sanitizeStoredDownloadFolder",()=>c);let s="obsidian",o=/^[a-zA-Z]:[\\/]/,n=/^[\p{L}\p{N}\p{M} _./-]+$/u,i=/[^\p{L}\p{N}\p{M} _.-]+/gu;function l(e){return String(e||"").trim()}function m(e){let t=String(e||"").normalize("NFKC").trim().replace(i," ").replace(/\s+/g," ").replace(/\.+$/g,"").slice(0,80).trim();return t&&"."!==t&&".."!==t?t:""}function d(e,t={}){let r=l(e);if(!r)return t.allowEmpty?{isValid:!0,error:"",normalizedValue:r}:{isValid:!1,error:"Please enter a relative folder path, such as obsidian or obsidian/chatgpt.",normalizedValue:r};if(r.startsWith("/"))return{isValid:!1,error:"Absolute paths are not supported. Use a relative path like obsidian/chatgpt.",normalizedValue:r};if(o.test(r))return{isValid:!1,error:"Windows absolute paths are not supported. Do not enter values like C:/Obsidian.",normalizedValue:r};if(r.includes("\\"))return{isValid:!1,error:"Use forward slashes (/) only. Backslashes are not supported in this field.",normalizedValue:r};if(!n.test(r))return{isValid:!1,error:"Only letters, numbers, spaces, -, _, ., and / are allowed.",normalizedValue:r};let a=r.split("/");return a.some(e=>!e.trim())?{isValid:!1,error:"Folder path cannot start or end with /, and cannot contain //.",normalizedValue:r}:a.some(e=>"."===e||".."===e)?{isValid:!1,error:"Folder path cannot contain . or .. segments.",normalizedValue:r}:{isValid:!0,error:"",normalizedValue:r}}function c(e){if(void 0===e)return s;let t=d(String(e||""),{allowEmpty:!0});return t.isValid?t.normalizedValue:""}},{"@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}],bH1y3:[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"ACCOUNT_STATE_KEY",()=>n),a.export(r,"loadAiSaverAccountState",()=>l),a.export(r,"saveAiSaverAccountState",()=>m),a.export(r,"clearAiSaverAccountState",()=>d),a.export(r,"getOrCreateInstallId",()=>c);var s=e("webextension-polyfill"),o=a.interopDefault(s);let n="chatgpt2obsidian:aisaver-account",i="chatgpt2obsidian:install-id",l=async()=>{let e=await (0,o.default).storage.local.get(n);return e[n]??null},m=async e=>(await (0,o.default).storage.local.set({[n]:e}),e),d=async()=>{await (0,o.default).storage.local.remove(n)},c=async()=>{let e=await (0,o.default).storage.local.get(i),t=e[i];if("string"==typeof t&&t)return t;let r=crypto.randomUUID();return await (0,o.default).storage.local.set({[i]:r}),r}},{"webextension-polyfill":"5lhhz","@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}],"5DDiD":[function(e,t,r){var a=e("@parcel/transformer-js/src/esmodule-helpers.js");a.defineInteropFlag(r),a.export(r,"AI_SAVER_PRICING_URL",()=>n),a.export(r,"buildAccountSignInUrl",()=>i),a.export(r,"getAiSaverAccountSnapshot",()=>l),a.export(r,"saveAiSaverAuthFromWebsite",()=>m),a.export(r,"disconnectAiSaverAccount",()=>d),a.export(r,"getBulkExportEntitlement",()=>c),a.export(r,"getValidAccessToken",()=>g);var s=e("./account");let o="https://api.chatgpt2notion.com",n="https://tools.aluo.app/pay/chatgpt-to-obsidian",i=async()=>{let e=await (0,s.getOrCreateInstallId)(),t=new URLSearchParams({extensionId:chrome.runtime.id,installId:e,source:"extension"});return`https://chatgpt2notion.com/account/session/?${t.toString()}`},l=async()=>{let[e,t,r]=await Promise.all([(0,s.getOrCreateInstallId)(),(0,s.loadAiSaverAccountState)(),i()]);return{installId:e,isAuthenticated:!!t?.accessToken,signInUrl:r,user:t?.user??null}},m=async({accessToken:e,expiresIn:t,refreshToken:r,user:a})=>{let o=await (0,s.saveAiSaverAccountState)({accessToken:e,expiresAt:Date.now()+1e3*Math.max(t-60,60),refreshToken:r,user:a});return await u(o).catch(e=>{console.warn("[ChatGPT2Obsidian][account] Extension activation failed.",{error:e instanceof Error?e.message:String(e)})}),o},d=async()=>{let e=await (0,s.loadAiSaverAccountState)();e?.refreshToken&&await fetch(`${o}/v1/auth/logout`,{body:JSON.stringify({refreshToken:e.refreshToken}),headers:{"content-type":"application/json"},method:"POST"}).catch(()=>null),await (0,s.clearAiSaverAccountState)()},c=async(e="chatgpt")=>{let t=await (0,s.getOrCreateInstallId)(),r=await g(),a=await fetch(`${o}/v1/extension/entitlements?platform=${encodeURIComponent(e)}`,{headers:{...r?{authorization:`Bearer ${r}`}:{},"x-aisaver-install-id":t}});return await a.json()},g=async()=>{let e=await (0,s.loadAiSaverAccountState)();return e?.accessToken?e.expiresAt>Date.now()+3e4?e.accessToken:await p(e):null},p=async e=>{let t=await (0,s.getOrCreateInstallId)(),r=await fetch(`${o}/v1/auth/refresh`,{body:JSON.stringify({clientType:"extension",installId:t,refreshToken:e.refreshToken}),headers:{"content-type":"application/json"},method:"POST"});if(!r.ok)return await (0,s.clearAiSaverAccountState)(),null;let a=await r.json();return await (0,s.saveAiSaverAccountState)({accessToken:a.accessToken,expiresAt:Date.now()+1e3*Math.max(a.expiresIn-60,60),refreshToken:a.refreshToken,user:a.user}),a.accessToken},u=async e=>{let t=await (0,s.getOrCreateInstallId)();await fetch(`${o}/v1/extension/activate`,{body:JSON.stringify({browser:"chrome",extensionId:chrome.runtime.id,installId:t,version:chrome.runtime.getManifest().version}),headers:{authorization:`Bearer ${e.accessToken}`,"content-type":"application/json"},method:"POST"})}},{"./account":"bH1y3","@parcel/transformer-js/src/esmodule-helpers.js":"hbR2Q"}]},["kgW6q"],"kgW6q","parcelRequire98d3"),globalThis.define=t;