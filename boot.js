/* Unlock and loader. The app's scripts ship encrypted in data.enc.
   The data key lives in localStorage (jt:key) after the first unlock, so the
   password and setup code are entered once per device and work offline. */
(function(){
"use strict";
const RUN = (document.currentScript.dataset.run || "").split(",").filter(Boolean);
const KEY = "jt:key";
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64e = u => btoa(String.fromCharCode.apply(null, u));

async function decryptBundle(raw){
  const res = await fetch("data.enc");
  if(!res.ok) throw new Error("fetch");
  const buf = new Uint8Array(await res.arrayBuffer());
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt({name:"AES-GCM", iv:buf.slice(0,12)}, key, buf.slice(12));
  return JSON.parse(new TextDecoder().decode(pt));
}
function runScript(src){
  return new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = URL.createObjectURL(new Blob([src], {type:"text/javascript"}));
    s.onload = ok; s.onerror = fail;
    document.body.appendChild(s);
  });
}
async function unwrap(pw){
  const kj = await (await fetch("key.json")).json();
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  const kek = await crypto.subtle.deriveKey({name:"PBKDF2", hash:"SHA-256", salt:b64d(kj.salt), iterations:kj.iter},
    base, {name:"AES-GCM", length:256}, false, ["decrypt"]);
  return new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM", iv:b64d(kj.iv)}, kek, b64d(kj.wrapped)));
}
/* Same format and merge as applyCode in app.js. */
function applySetupCode(txt){
  const m = txt.trim().match(/^JT1:(.+)$/s); if(!m) throw new Error("code");
  const o = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/\s/g,"")))));
  const get = (k,d) => { try{ const v = localStorage.getItem("jt:"+k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } };
  const priv = get("private", {conf:{}, links:{}});
  priv.conf = {...(priv.conf||{}), ...(o.conf||{})}; priv.links = {...(priv.links||{}), ...(o.links||{})};
  localStorage.setItem("jt:private", JSON.stringify(priv));
  const checks = {...get("checks", {}), ...(o.checks||{}), "todo:td-setup":1};
  localStorage.setItem("jt:checks", JSON.stringify(checks));
  if(o.went) localStorage.setItem("jt:went", JSON.stringify({...get("went", {}), ...o.went}));
  if(o.notes) localStorage.setItem("jt:notes", JSON.stringify({...get("notes", {}), ...o.notes}));
}

async function start(raw){
  const files = await decryptBundle(raw);
  for(const f of RUN) await runScript(files[f]);
}

function lockScreen(msg){
  const box = document.createElement("div");
  box.id = "lock";
  box.style.cssText = "position:fixed;inset:0;z-index:200;background:#f5efe3;color:#2a241c;display:flex;align-items:center;justify-content:center;padding:24px;font:16px/1.4 system-ui,sans-serif";
  box.innerHTML = `<form style="width:100%;max-width:360px;display:grid;gap:12px">
    <h1 style="margin:0;font-size:1.4rem">Locked</h1>
    <p style="margin:0;color:#6b6156">Enter the password once on this device.</p>
    <input id="lk-pw" type="password" autocomplete="current-password" placeholder="Password" required style="font:inherit;padding:12px;border:1px solid #c9bfae;border-radius:10px">
    <textarea id="lk-code" rows="3" placeholder="Setup code (optional, JT1:...)" style="font:inherit;padding:12px;border:1px solid #c9bfae;border-radius:10px"></textarea>
    <button style="font:inherit;font-weight:600;padding:12px;border:0;border-radius:10px;background:#a63a28;color:#fff">Unlock</button>
    <p id="lk-msg" style="margin:0;color:#a63a28;min-height:1.4em">${msg||""}</p></form>`;
  document.body.appendChild(box);
  const form = box.querySelector("form"), out = box.querySelector("#lk-msg");
  form.addEventListener("submit", async e => {
    e.preventDefault(); out.textContent = "Unlocking...";
    let raw;
    try{ raw = await unwrap(box.querySelector("#lk-pw").value); }
    catch(err){ out.textContent = navigator.onLine ? "Wrong password." : "You're offline. Connect once to unlock."; return; }
    const code = box.querySelector("#lk-code").value.trim();
    if(code){ try{ applySetupCode(code); }catch(err){ out.textContent = "Password OK, but that setup code didn't work."; return; } }
    localStorage.setItem(KEY, b64e(raw));
    box.remove();
    start(raw).catch(() => lockScreen("Couldn't load the app. Try again."));
  });
}

const saved = localStorage.getItem(KEY);
if(saved){
  start(b64d(saved)).catch(err => {
    /* A failed decrypt means the key was rotated: ask again. A failed fetch just means offline and uncached. */
    if(err && err.name === "OperationError"){ localStorage.removeItem(KEY); lockScreen("The password changed. Enter the new one."); }
    else lockScreen("Couldn't load. Connect to the internet once and reopen.");
  });
} else lockScreen();

/* An installed app often resumes instead of reloading, so check for a new version whenever it comes to the front. */
document.addEventListener("visibilitychange", () => {
  if(document.visibilityState === "visible" && navigator.serviceWorker)
    navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
});
})();
