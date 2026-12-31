/* ============================================================
   members.js — 구성원 전용 게시판 (비밀번호로 푸는 암호화 문서)
   ------------------------------------------------------------
   GitHub Pages 에는 서버가 없어 로그인으로 막을 수 없습니다.
   그래서 문서를 AES-GCM 으로 암호화해 저장소에 올리고, 비밀번호를
   아는 사람의 브라우저에서만 풀어서 보여 줍니다.

     data/members/board.enc.json   ← 암호문 (저장소에 올라감)
     data/members/board.source.json ← 평문 (.gitignore, 올라가지 않음)

   비밀번호를 바꾸려면 tools/encrypt_board.html 을 브라우저로 열어
   새 비밀번호로 다시 암호화한 뒤 board.enc.json 을 교체하세요.
   ============================================================ */
(function (global) {
  "use strict";

  var ENC_PATH = "data/members/board.enc.json";
  var SS_KEY = "compass.members.pass";
  var board = null;

  /* ---------- crypto ---------- */

  function b64d(s) {
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function deriveKey(pass, salt, iter) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: "PBKDF2", salt: salt, iterations: iter, hash: "SHA-256" },
          base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      });
  }

  function decrypt(pack, pass) {
    return deriveKey(pass, b64d(pack.salt), pack.iter).then(function (key) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(pack.iv) }, key, b64d(pack.ct));
    }).then(function (buf) {
      return JSON.parse(new TextDecoder().decode(buf));
    });
  }

  /* ---------- small helpers ---------- */

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (html != null) n.innerHTML = html;
    return n;
  }
  /* 한글 / English 한 쌍 */
  function bi(ko, en, cls) {
    return '<div class="bi ' + (cls || "") + '">' +
           '<div class="bi__ko" lang="ko">' + ko + "</div>" +
           '<div class="bi__en" lang="en">' + en + "</div></div>";
  }
  function pairList(tag, items, cls) {
    var ko = items.map(function (p) { return "<li>" + esc(p[0]) + "</li>"; }).join("");
    var en = items.map(function (p) { return "<li>" + esc(p[1]) + "</li>"; }).join("");
    return bi("<" + tag + ">" + ko + "</" + tag + ">",
              "<" + tag + ">" + en + "</" + tag + ">", cls);
  }

  /* ---------- block rendering ---------- */

  function block(b) {
    var t = b[0];
    if (t === "h2")   return '<h2 class="doc__h2">' + esc(b[1]) +
                             '<span class="doc__h2en">' + esc(b[2]) + "</span></h2>";
    if (t === "sub")  return '<h3 class="doc__h3">' + esc(b[1]) +
                             '<span class="doc__h3en">' + esc(b[2]) + "</span></h3>";
    if (t === "lead") return bi("<p>" + esc(b[1]) + "</p>", "<p>" + esc(b[2]) + "</p>", "bi--lead");
    if (t === "p")    return bi("<p>" + esc(b[1]) + "</p>", "<p>" + esc(b[2]) + "</p>");
    if (t === "note") return bi("<p>" + esc(b[1]) + "</p>", "<p>" + esc(b[2]) + "</p>", "bi--note");
    if (t === "case") return bi('<p><b>있었던 일.</b> ' + esc(b[1]) + "</p>",
                                "<p><b>What happened.</b> " + esc(b[2]) + "</p>", "bi--case");
    if (t === "case2") return pairList("ul", b[1], "bi--case");
    if (t === "warn") return pairList("ul", b[1], "bi--warn");
    if (t === "ul")   return pairList("ul", b[1]);
    if (t === "ol")   return pairList("ol", b[1]);
    if (t === "check") {
      var ko = b[1].map(function (p) { return "<li>" + esc(p[0]) + "</li>"; }).join("");
      var en = b[1].map(function (p) { return "<li>" + esc(p[1]) + "</li>"; }).join("");
      return bi('<ul class="checks">' + ko + "</ul>", '<ul class="checks">' + en + "</ul>");
    }
    if (t === "code") return '<pre class="doc__code"><code>' + esc(b[1]) + "</code></pre>";
    if (t === "table") {
      var head = b[1].map(function (p) {
        return "<th>" + esc(p[0]) + '<span class="th-en">' + esc(p[1]) + "</span></th>";
      }).join("");
      var rows = b[2].map(function (r) {
        return "<tr>" + r.map(function (c) {
          var same = c[0] === c[1];
          return "<td>" + '<span class="td-ko">' + esc(c[0]) + "</span>" +
                 (same ? "" : '<span class="td-en">' + esc(c[1]) + "</span>") + "</td>";
        }).join("") + "</tr>";
      }).join("");
      return '<div class="doc__tablewrap"><table class="doc__table"><thead><tr>' +
             head + "</tr></thead><tbody>" + rows + "</tbody></table></div>";
    }
    return "";
  }

  /* ---------- views ---------- */

  function fileButtons(doc) {
    if (!doc.files || !doc.files.length) return "";
    return '<div class="doc__files">' + doc.files.map(function (f, i) {
      return '<button class="btn btn--ghost" type="button" data-file="' + i + '">⬇ ' +
             esc(f.label[0]) + " · " + esc(f.label[1]) + "</button>";
    }).join("") + "</div>";
  }

  function download(f) {
    var bin = b64d(f.b64);
    var url = URL.createObjectURL(new Blob([bin], { type: f.type }));
    var a = document.createElement("a");
    a.href = url; a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function renderList(root) {
    var cards = board.docs.map(function (d) {
      return '<a class="mcard" href="#' + esc(d.id) + '">' +
        "<h3>" + esc(d.title[0]) + '<span class="mcard__en">' + esc(d.title[1]) + "</span></h3>" +
        '<p class="mcard__desc" lang="ko">' + esc(d.desc[0]) + "</p>" +
        '<p class="mcard__desc mcard__desc--en" lang="en">' + esc(d.desc[1]) + "</p>" +
        '<span class="mcard__meta">' + esc(d.meta[0]) +
        (d.files && d.files.length ? " · PDF" : "") + "</span></a>";
    }).join("");
    root.innerHTML =
      '<div class="wrap">' +
        '<div class="board-head">' +
          "<h1>" + esc(board.channel[0]) + '<span class="board-head__en">' +
          esc(board.channel[1]) + "</span></h1>" +
          '<p class="muted">' + esc(board.intro[0]) + "<br>" +
          '<span lang="en">' + esc(board.intro[1]) + "</span></p>" +
        "</div>" +
        '<div class="mcards">' + cards + "</div>" +
      "</div>";
  }

  function renderDoc(root, doc) {
    root.innerHTML =
      '<div class="wrap">' +
        '<p class="doc__back"><a href="#">← ' + esc(board.channel[0]) + "</a></p>" +
        '<article class="doc">' +
          '<header class="doc__head">' +
            "<h1>" + esc(doc.title[0]) + '<span class="doc__titleen">' + esc(doc.title[1]) + "</span></h1>" +
            '<p class="muted">' + esc(doc.meta[0]) + "</p>" +
            fileButtons(doc) +
          "</header>" +
          doc.blocks.map(block).join("") +
        "</article>" +
      "</div>";
    root.querySelectorAll("[data-file]").forEach(function (b) {
      b.addEventListener("click", function () { download(doc.files[+b.dataset.file]); });
    });
  }

  function route(root) {
    var id = location.hash.replace(/^#/, "");
    var doc = board.docs.filter(function (d) { return d.id === id; })[0];
    if (doc) renderDoc(root, doc); else renderList(root);
    window.scrollTo(0, 0);
  }

  /* ---------- gate ---------- */

  function unlock(root, pack, pass, remember, onFail) {
    return decrypt(pack, pass).then(function (data) {
      board = data;
      if (remember) { try { sessionStorage.setItem(SS_KEY, pass); } catch (e) {} }
      root.classList.add("is-open");
      route(root);
      window.addEventListener("hashchange", function () { route(root); });
    }).catch(function () {
      try { sessionStorage.removeItem(SS_KEY); } catch (e) {}
      if (onFail) onFail();
    });
  }

  function gate(root, pack) {
    root.innerHTML =
      '<div class="wrap gate-wrap"><div class="gate">' +
        '<h1>구성원 전용 <span class="gate__en">Members only</span></h1>' +
        '<p class="muted">연구실 공용 비밀번호를 입력하세요.<br>' +
        '<span lang="en">Enter the lab passphrase.</span></p>' +
        '<form class="gate__form" autocomplete="off">' +
          '<input type="password" name="pass" required ' +
            'placeholder="비밀번호 / passphrase" aria-label="passphrase">' +
          '<button class="btn btn--primary" type="submit">열기 · Open</button>' +
          '<label class="gate__remember"><input type="checkbox" name="remember" checked> ' +
            '이 브라우저에서 기억 (탭을 닫으면 지워짐) · Remember in this tab</label>' +
          '<p class="gate__err" hidden>비밀번호가 맞지 않습니다. · That passphrase did not work.</p>' +
        "</form>" +
        '<p class="gate__note">문서는 암호화되어 저장소에 올라갑니다. 비밀번호 없이는 내용을 읽을 수 없습니다.<br>' +
        '<span lang="en">Documents are stored encrypted. Without the passphrase the content cannot be read.</span></p>' +
      "</div></div>";

    var form = root.querySelector(".gate__form");
    var err = root.querySelector(".gate__err");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      err.hidden = true;
      var pass = form.pass.value;
      var btn = form.querySelector("button");
      btn.disabled = true; btn.textContent = "여는 중… · Opening…";
      unlock(root, pack, pass, form.remember.checked, function () {
        btn.disabled = false; btn.textContent = "열기 · Open";
        err.hidden = false; form.pass.value = ""; form.pass.focus();
      });
    });
    form.pass.focus();
  }

  function init(sel) {
    var root = document.querySelector(sel);
    if (!root) return;
    root.innerHTML = '<div class="wrap"><p class="muted">불러오는 중… · Loading…</p></div>';
    fetch(ENC_PATH, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (pack) {
      var saved = null;
      try { saved = sessionStorage.getItem(SS_KEY); } catch (e) {}
      if (saved) {
        unlock(root, pack, saved, false, function () { gate(root, pack); });
      } else {
        gate(root, pack);
      }
    }).catch(function () {
      root.innerHTML = '<div class="wrap"><p class="muted">게시판 파일을 불러오지 못했습니다. ' +
        "(data/members/board.enc.json)<br>" +
        '<span lang="en">Could not load the board file.</span></p></div>';
    });
  }

  global.Members = { init: init };
})(this);
