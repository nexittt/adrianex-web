(function () {
  // Odredište forme. Nakon potvrde FormSubmit-a ovdje upisati dobijeni nasumični niz (alias) umjesto kodirane adrese.
  var ALIAS = "";
  var K = "bW9jLmxpYW1nQGFqbm9wYXMubmV2ZW4=";
  function target() { return ALIAS || atob(K).split("").reverse().join(""); }

  // Popuni temu iz linka (?tema=E-Spedicija)
  var tema = new URLSearchParams(location.search).get("tema");
  var sel = document.getElementById("f-tema");
  if (tema && sel) { for (var i = 0; i < sel.options.length; i++) { if (sel.options[i].text === tema) sel.selectedIndex = i; } }

  var form = document.getElementById("contact-form");
  if (!form) return;
  var msg = document.getElementById("form-msg");

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    msg.className = ""; msg.textContent = "";
    var req = form.querySelectorAll("[required]");
    for (var j = 0; j < req.length; j++) {
      if (!req[j].value.trim() || (req[j].type === "email" && !/^\S+@\S+\.\S+$/.test(req[j].value))) {
        msg.className = "err"; msg.textContent = "Molimo popunite obavezna polja (*) i ispravnu e-poštu."; req[j].focus(); return;
      }
    }
    var data = {};
    new FormData(form).forEach(function (v, k) { data[k] = v; });
    data._subject = "Upit sa adrianex.org — " + (data.Tema || "");
    data._template = "table";
    data._captcha = "false";
    var btn = form.querySelector("button"); btn.disabled = true; btn.textContent = "Šaljem...";
    fetch("https://formsubmit.co/ajax/" + target(), {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(data)
    }).then(function (r) { return r.json(); }).then(function (r) {
      if (r.success === "true" || r.success === true) {
        form.reset(); msg.className = "ok"; msg.textContent = "Hvala! Poruka je poslata — javićemo vam se uskoro.";
      } else { throw new Error(r.message || "greška"); }
    }).catch(function () {
      msg.className = "err"; msg.textContent = "Poruka trenutno nije poslata. Pokušajte ponovo za nekoliko minuta.";
    }).finally(function () { btn.disabled = false; btn.textContent = "Pošaljite poruku"; });
  });
})();
