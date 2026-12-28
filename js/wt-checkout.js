/*
 * wt-checkout.js — avisa a WeTrackr "begin_checkout" (Iniciar Checkout no funil)
 * quando o cliente clica num link do checkout (externo ou o nosso /checkout/).
 *
 * Por quê: o wetrackr.js só reconhece checkouts da Hubla, Kiwify, Hotmart e
 * Cakto. O nosso checkout (pagamentosegurocheckout.space) não está na lista,
 * então o clique nunca virava "Iniciar Checkout". Este arquivo manda o mesmo
 * evento, no mesmo formato e para o mesmo endpoint que o wetrackr.js usa.
 *
 * Usado em: index.html (front) e back/index.html.
 */
(function () {
  "use strict";

  var DASHBOARD = "SOHCJ7XV";
  var ENDPOINT = "https://api.wetrackr.com.br/api/track/navigation";
  var CHECKOUT_HOSTS = ["pagamentosegurocheckout.space"];
  // Checkout próprio (Pix via API Velani), no mesmo domínio do site.
  var CHECKOUT_PATH = /^\/checkout(\/|$)/;
  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];

  function getCookie(name) {
    var m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]+)"));
    return m ? decodeURIComponent(m[1]) : "";
  }
  function stored(k) {
    try { return localStorage.getItem(k) || ""; } catch (e) { return ""; }
  }
  function isCheckoutHost(hostname) {
    for (var i = 0; i < CHECKOUT_HOSTS.length; i++) {
      var h = CHECKOUT_HOSTS[i];
      if (hostname === h || hostname.slice(-(h.length + 1)) === "." + h) return true;
    }
    return false;
  }
  function eventId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function sendBeginCheckout() {
    var url = new URL(location.href);
    var body = new URLSearchParams();
    body.set("dashboard_code", DASHBOARD);
    body.set("event_name", "begin_checkout");
    body.set("event_id", eventId());
    body.set("event_timestamp", String(Math.floor(Date.now() / 1000)));
    var clickId = (window.WeTrackr && window.WeTrackr.clickId) || getCookie("wt_sck") || stored("sck");
    if (clickId) body.set("external_id", clickId);
    var fbc = getCookie("_fbc"), fbp = getCookie("_fbp");
    if (fbc) body.set("fbc", fbc);
    if (fbp) body.set("fbp", fbp);
    body.set("page_hostname", location.hostname);
    body.set("page_url", location.href);
    body.set("page_path", location.pathname);
    if (document.title) body.set("page_title", document.title);
    if (document.referrer) body.set("page_referrer", document.referrer);
    UTM_KEYS.forEach(function (k) {
      var v = url.searchParams.get(k) || stored(k);
      if (v) body.set(k, v);
    });
    // Mesmo pixel forçado na tag da WeTrackr (data-wt-pixel), pra o
    // InitiateCheckout ir pro mesmo pixel da Meta que o PageView.
    var tag = document.querySelector('script[src*="wetrackr.com.br/wetrackr.js"]');
    var pixel = tag && tag.getAttribute("data-wt-pixel");
    if (pixel && /^[1-9][0-9]*$/.test(pixel)) body.set("target_pixel_id", pixel);

    // sendBeacon sobrevive à troca de página (o clique leva pro checkout).
    try { if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, body)) return; } catch (e) {}
    try {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: body.toString(), credentials: "omit", keepalive: true, mode: "cors"
      }).catch(function () {});
    } catch (e) {}
  }

  function isCheckoutLink(u) {
    if (isCheckoutHost(u.hostname)) return true;
    return u.hostname === location.hostname && CHECKOUT_PATH.test(u.pathname);
  }

  // Leva as UTMs/sck da URL do anúncio pro /checkout/ (ele lê da própria URL).
  function carryQuery(a, u) {
    if (u.hostname !== location.hostname || !location.search) return;
    var cur = new URLSearchParams(location.search), changed = false;
    cur.forEach(function (v, k) {
      if (!u.searchParams.has(k)) { u.searchParams.set(k, v); changed = true; }
    });
    if (changed) a.setAttribute("href", u.pathname + u.search + u.hash);
  }

  var sentThisPage = false;
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (!isCheckoutLink(u)) return;
    carryQuery(a, u);
    if (sentThisPage) return;
    sentThisPage = true;
    sendBeginCheckout();
  }, true);
})();
