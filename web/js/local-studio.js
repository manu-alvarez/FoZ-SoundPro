// Managed public FoZ gateway; no private address or credentials in the client.
window.FOZ_PRIVATE_STUDIO = false;
window.FOZ_PUBLIC_API = ["https://manuelalvarez.dev", "https://manu-alvarez.github.io"].includes(location.origin)
  ? "https://foz-rhythm-local.manuelalvarezdianez.workers.dev" : null;
