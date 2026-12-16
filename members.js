import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged,
  sendEmailVerification, sendPasswordResetEmail, updateProfile } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, getDocs, updateDoc, collection, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js?v=3";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
auth.languageCode = "sr";
const db = getFirestore(app);
const page = document.body.dataset.page;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ERR = {
  "auth/email-already-in-use": "Nalog sa ovom e-poštom već postoji. Prijavite se ili obnovite lozinku.",
  "auth/invalid-email": "E-pošta nije ispravna.",
  "auth/weak-password": "Lozinka mora imati najmanje 8 znakova.",
  "auth/invalid-credential": "Pogrešna e-pošta ili lozinka.",
  "auth/wrong-password": "Pogrešna e-pošta ili lozinka.",
  "auth/user-not-found": "Pogrešna e-pošta ili lozinka.",
  "auth/too-many-requests": "Previše pokušaja. Pokušajte ponovo za nekoliko minuta.",
  "permission-denied": "Nemate pravo pristupa."
};
const errMsg = (e) => ERR[e?.code] || "Došlo je do greške. Pokušajte ponovo.";
function show(el, cls, text) { el.className = cls; el.textContent = text; }

// Zaglavlje: link "Prijava" / "Članski dio"
const navLink = document.getElementById("nav-member");
onAuthStateChanged(auth, (u) => { if (navLink && u) { navLink.textContent = "Članski dio"; navLink.href = "clanovi.html"; } });

// Obavještenje administratoru o novoj registraciji (preko istog servisa kao kontakt forma)
const K = "bW9jLmxpYW1nQGFqbm9wYXMubmV2ZW4=";
function notifyAdmin(d) {
  const to = (window.FORM_ALIAS || atob(K).split("").reverse().join(""));
  return fetch("https://formsubmit.co/ajax/" + to, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ _subject: "Nova registracija na adrianex.org — " + d.firma, _template: "table", _captcha: "false",
      "Ime i prezime": d.ime + " " + d.prezime, "E-pošta": d.email, Telefon: d.telefon, Funkcija: d.funkcija,
      Firma: d.firma, "JIB/PIB": d.jib, Djelatnost: d.djelatnost, "Broj zaposlenih": d.zaposleni,
      Grad: d.grad, "Država": d.drzava, Odobravanje: "https://adrianex.org/admin.html" })
  }).catch(() => {});
}

// ---------------- REGISTRACIJA ----------------
if (page === "registracija") {
  const f = $("#reg-form"), msg = $("#reg-msg");
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f).entries());
    for (const el of f.querySelectorAll("[required]")) {
      if ((el.type === "checkbox" && !el.checked) || (el.type !== "checkbox" && !el.value.trim())) {
        show(msg, "err", "Molimo popunite sva obavezna polja (*)."); el.focus(); return;
      }
    }
    if (d.lozinka.length < 8) { show(msg, "err", "Lozinka mora imati najmanje 8 znakova."); return; }
    if (d.lozinka !== d.lozinka2) { show(msg, "err", "Lozinke se ne podudaraju."); return; }
    const btn = f.querySelector("button"); btn.disabled = true; btn.textContent = "Registrujem...";
    try {
      const cred = await createUserWithEmailAndPassword(auth, d.email.trim(), d.lozinka);
      await updateProfile(cred.user, { displayName: d.ime + " " + d.prezime });
      const rec = { ime: d.ime, prezime: d.prezime, email: d.email.trim(), telefon: d.telefon, funkcija: d.funkcija,
        firma: d.firma, jib: d.jib, djelatnost: d.djelatnost, zaposleni: d.zaposleni, grad: d.grad, drzava: d.drzava,
        status: "pending", createdAt: serverTimestamp() };
      await setDoc(doc(db, "members", cred.user.uid), rec);
      await sendEmailVerification(cred.user, { url: "https://adrianex.org/clanovi.html" }).catch(() => {});
      notifyAdmin(rec);
      f.hidden = true;
      $("#reg-done").hidden = false;
    } catch (err) {
      show(msg, "err", errMsg(err));
    } finally { btn.disabled = false; btn.textContent = "Registrujte se"; }
  });
}

// ---------------- PRIJAVA ----------------
if (page === "prijava") {
  const f = $("#login-form"), msg = $("#login-msg");
  onAuthStateChanged(auth, (u) => { if (u) location.href = "clanovi.html"; });
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = f.querySelector("button"); btn.disabled = true;
    try { await signInWithEmailAndPassword(auth, f.email.value.trim(), f.lozinka.value); }
    catch (err) { show(msg, "err", errMsg(err)); btn.disabled = false; }
  });
  $("#forgot").addEventListener("click", async (e) => {
    e.preventDefault();
    const em = f.email.value.trim();
    if (!em) { show(msg, "err", "Upišite e-poštu pa kliknite ponovo na „Zaboravljena lozinka“."); return; }
    try { await sendPasswordResetEmail(auth, em); show(msg, "ok", "Poslali smo vam link za novu lozinku na " + em + "."); }
    catch (err) { show(msg, "err", errMsg(err)); }
  });
}

// ---------------- ČLANSKI DIO ----------------
if (page === "clanovi") {
  onAuthStateChanged(auth, async (u) => {
    if (!u) { location.href = "prijava.html"; return; }
    $("#who").textContent = u.displayName || u.email;
    $("#logout").onclick = () => signOut(auth).then(() => (location.href = "index.html"));
    let m = null;
    try { const s = await getDoc(doc(db, "members", u.uid)); m = s.exists() ? s.data() : null; } catch (e) {}
    if (!u.emailVerified) {
      $("#state").innerHTML = `<div class="card notice"><h3>Potvrdite e-poštu</h3><p>Poslali smo vam link za potvrdu na <b>${esc(u.email)}</b>. Nakon potvrde osvježite ovu stranicu.</p><button class="btn btn-ghost" id="resend">Pošalji link ponovo</button></div>`;
      $("#resend").onclick = () => sendEmailVerification(u, { url: "https://adrianex.org/clanovi.html" }).then(() => alert("Link je ponovo poslat."));
      return;
    }
    if (!m || m.status !== "approved") {
      const rej = m && m.status === "rejected";
      $("#state").innerHTML = `<div class="card notice"><h3>${rej ? "Zahtjev nije odobren" : "Vaš nalog čeka odobrenje"}</h3><p>${rej ? "Za više informacija kontaktirajte nas preko kontakt forme." : "Hvala na registraciji! Naš tim pregleda zahtjev i obično ga odobri u toku jednog radnog dana. Dobićete pristup uputstvima i demo aplikacijama."}</p></div>`;
      return;
    }
    $("#state").hidden = true;
    $("#member-content").hidden = false;
    $("#hello").textContent = m.ime;
    let content = null;
    try { const c = await getDoc(doc(db, "content", "demo")); content = c.exists() ? c.data() : null; } catch (e) {}
    const apps = content?.apps || [];
    $("#demo-user").textContent = content?.user || "—";
    $("#demo-pass").textContent = content?.pass || "—";
    $("#apps").innerHTML = apps.length ? apps.map((a) => `
      <div class="card app-card">
        <div class="icon">${esc(a.icon || "🧩")}</div>
        <h3>${esc(a.name)}</h3>
        <p>${esc(a.desc || "")}</p>
        <div class="app-actions">
          ${a.url ? `<a class="btn btn-primary" href="${esc(a.url)}" target="_blank" rel="noopener">Otvori demo</a>` : `<span class="btn btn-ghost disabled">Demo uskoro</span>`}
          ${a.manual ? `<a class="btn btn-ghost" href="${esc(a.manual)}" target="_blank" rel="noopener">Uputstvo</a>` : `<span class="muted">Uputstvo u pripremi</span>`}
        </div>
      </div>`).join("") : `<p class="muted">Demo aplikacije će uskoro biti dostupne.</p>`;
  });
}

// ---------------- ADMIN ----------------
const DEFAULT_CONTENT = {
  user: "demo123", pass: "demo123",
  apps: [
    { name: "Core OS", icon: "🧭", desc: "Modularna ERP platforma", url: "", manual: "" },
    { name: "E-Spedicija", icon: "🚚", desc: "Špedicija i carina", url: "", manual: "" },
    { name: "Finansije", icon: "💰", desc: "Modul FIN", url: "", manual: "" },
    { name: "Nabavka", icon: "🛒", desc: "Modul NAB", url: "", manual: "" },
    { name: "Prodaja", icon: "📈", desc: "Modul PRO", url: "", manual: "" },
    { name: "Skladište", icon: "📦", desc: "Modul SKL", url: "", manual: "" },
    { name: "Ljudski resursi", icon: "🧑‍💼", desc: "Modul HR", url: "", manual: "" },
    { name: "Med Core", icon: "🩺", desc: "Zdravstvene ustanove", url: "", manual: "" },
    { name: "Stay Core", icon: "🏨", desc: "Hoteli i smještaj", url: "", manual: "" },
    { name: "Wellness & Spa", icon: "💆", desc: "Wellness i spa centri", url: "", manual: "" },
    { name: "Timber Core", icon: "🌲", desc: "Drvna industrija", url: "", manual: "" }
  ]
};

if (page === "admin") {
  onAuthStateChanged(auth, async (u) => {
    if (!u) { location.href = "prijava.html"; return; }
    let rows = [];
    try {
      const snap = await getDocs(query(collection(db, "members"), orderBy("createdAt", "desc")));
      rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (e) {
      $("#admin").innerHTML = `<div class="card notice"><h3>Nemate administratorski pristup</h3><p>Prijavljeni ste kao ${esc(u.email)}.</p></div>`;
      return;
    }
    $("#admin").hidden = false;
    const render = () => {
      const flt = $("#flt").value;
      const list = rows.filter((r) => flt === "all" || r.status === flt);
      $("#count").textContent = `${rows.filter((r) => r.status === "pending").length} čeka odobrenje · ukupno ${rows.length}`;
      $("#tbody").innerHTML = list.map((r) => `
        <tr>
          <td><b>${esc(r.ime)} ${esc(r.prezime)}</b><br><small>${esc(r.email)}<br>${esc(r.telefon)} · ${esc(r.funkcija)}</small></td>
          <td><b>${esc(r.firma)}</b><br><small>JIB/PIB: ${esc(r.jib)}<br>${esc(r.djelatnost)} · ${esc(r.zaposleni)}</small></td>
          <td>${esc(r.grad)}, ${esc(r.drzava)}<br><small>${r.createdAt?.toDate ? r.createdAt.toDate().toLocaleString("sr-Latn") : ""}</small></td>
          <td><span class="pill ${r.status === "approved" ? "p-ok" : r.status === "rejected" ? "p-w" : "p-b"}">${{ approved: "Odobren", rejected: "Odbijen", pending: "Čeka" }[r.status] || r.status}</span></td>
          <td class="acts">
            ${r.status !== "approved" ? `<button class="btn btn-primary sm" data-id="${r.id}" data-s="approved">Odobri</button>` : ""}
            ${r.status !== "rejected" ? `<button class="btn btn-ghost sm" data-id="${r.id}" data-s="rejected">Odbij</button>` : ""}
          </td>
        </tr>`).join("") || `<tr><td colspan="5" class="muted">Nema zapisa.</td></tr>`;
    };
    $("#flt").onchange = render;
    $("#tbody").onclick = async (e) => {
      const b = e.target.closest("button[data-id]"); if (!b) return;
      b.disabled = true;
      try {
        await updateDoc(doc(db, "members", b.dataset.id), { status: b.dataset.s, reviewedAt: serverTimestamp() });
        rows.find((r) => r.id === b.dataset.id).status = b.dataset.s; render();
      } catch (err) { alert(errMsg(err)); b.disabled = false; }
    };
    render();
    // Sadržaj članskog dijela (demo pristup i aplikacije)
    const c = await getDoc(doc(db, "content", "demo")).catch(() => null);
    $("#content-json").value = JSON.stringify(c && c.exists() ? c.data() : DEFAULT_CONTENT, null, 2);
    $("#save-content").onclick = async () => {
      const m = $("#content-msg");
      try { const data = JSON.parse($("#content-json").value); await setDoc(doc(db, "content", "demo"), data); show(m, "ok", "Sačuvano."); }
      catch (err) { show(m, "err", err instanceof SyntaxError ? "JSON nije ispravan: " + err.message : errMsg(err)); }
    };
    $("#logout").onclick = () => signOut(auth).then(() => (location.href = "index.html"));
  });
}
