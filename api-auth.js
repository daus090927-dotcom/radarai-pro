// api-auth.js — otomatis menempelkan token login Firebase ke setiap panggilan /api/*
// Pasang SEBELUM script lain di index.html.
(function () {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    try {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      if (url.startsWith("/api/") && window.firebase && firebase.apps && firebase.apps.length) {
        const user = firebase.auth().currentUser;
        if (user) {
          const token = await user.getIdToken();
          init = Object.assign({}, init);
          const h = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
          if (!h.has("Authorization")) h.set("Authorization", "Bearer " + token);
          init.headers = h;
        }
      }
    } catch (_) {}
    return nativeFetch(input, init);
  };
})();