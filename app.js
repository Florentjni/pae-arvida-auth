/* Page autonome : aucune navigation du téléphone vers ngrok. */
(() => {
  "use strict";
  const title = document.getElementById("title");
  const status = document.getElementById("status");
  const identity = document.getElementById("identity");
  const form = document.getElementById("mcp-form");
  const input = document.getElementById("mcp-code");
  const submit = document.getElementById("submit");
  let formToken = null;

  function fail(error) {
    status.textContent = error.message || "Connexion indisponible. Relancez le QR sur la box.";
  }

  async function api(action, values) {
    const base = new URL(window.ARVIDA_CONFIG.backendOrigin);
    if (base.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(base.hostname)) {
      throw new Error("Adresse de connexion invalide.");
    }
    const response = await fetch(new URL(`/api/v1/auth/qr/static/${action}`, base.origin), {
      method: "POST",
      headers: { "ngrok-skip-browser-warning": "1" },
      body: new URLSearchParams(values),
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    if (!(response.headers.get("content-type") || "").includes("application/json")) {
      throw new Error("Le service est indisponible. Réessayez depuis la box.");
    }
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "Connexion refusée.");
    return result;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!formToken || submit.disabled || !form.reportValidity()) return;
    submit.disabled = true;
    const code = input.value;
    input.value = "";
    try {
      await api("mcp", { form_token: formToken, mcp_code: code });
      formToken = null;
      identity.hidden = true;
      title.textContent = "Code MCP enregistré";
      status.textContent = "Vous pouvez reposer votre téléphone. La box poursuit votre demande ; Cassandra vérifiera le code.";
    } catch (error) {
      fail(error);
      submit.disabled = false;
    }
  });

  async function init() {
    const url = new URL(window.location.href);
    const scan = new URLSearchParams(url.hash.slice(1)).get("scan");
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const error = url.searchParams.get("error");
    // Pas de code OAuth ni jeton de scan dans l'historique après traitement.
    history.replaceState(null, "", url.pathname);
    if (state && (code || error)) {
      status.textContent = "Vérification de votre compte Google…";
      const result = await api("callback", { state, ...(code ? { code } : { error }) });
      formToken = result.form_token;
      document.getElementById("email").textContent = result.email;
      document.getElementById("question").textContent = `Question : ${result.question}`;
      title.textContent = "Identité Google vérifiée";
      status.textContent = "Saisissez votre code MCP pour continuer.";
      identity.hidden = false;
      input.focus();
    } else if (scan) {
      status.textContent = "Ouverture de la connexion Google…";
      const result = await api("start", { scan_token: scan });
      const destination = new URL(result.authorization_url);
      if (destination.origin !== "https://accounts.google.com" || destination.pathname !== "/o/oauth2/v2/auth") {
        throw new Error("Adresse de connexion Google invalide.");
      }
      window.location.replace(destination.href);
    } else {
      status.textContent = "Scannez le QR affiché sur votre box pour commencer.";
    }
  }
  init().catch(fail);
})();
