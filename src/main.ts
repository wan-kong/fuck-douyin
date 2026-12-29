import { createApp } from 'vue';
import './style.css';
import App from './App.vue';
import { isFeedHost, isLiveHost } from './core/hosts';
import { startConfigSync } from './config/store';
import { startFeatures } from './features';

const HOST_ID = 'fd-root-box';
const supported = isFeedHost(location.hostname) || isLiveHost(location.hostname);
const localDev = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(location.hostname);
let dispose: (() => void) | undefined;

function mount(): void {
  // The DOM is shared even when the dev and installed scripts run in separate sandboxes.
  if (!document.body || document.getElementById(HOST_ID)) return;
  const host = document.createElement('div');
  host.id = HOST_ID;
  document.body.appendChild(host);

  const app = createApp(App);
  const stopConfig = startConfigSync();
  app.mount(host);
  const stopFeatures = supported ? startFeatures() : undefined;

  // Observe only direct children. Recover from a replaced body without ever
  // removing another instance's host, even if it claimed the ID in the meantime.
  const observer = new MutationObserver(() => {
    if (!document.body || host.isConnected) return;
    if (document.getElementById(HOST_ID)) {
      dispose?.();
      return;
    }
    document.body.appendChild(host);
    observeHost();
  });

  function observeHost() {
    observer.disconnect();
    observer.observe(document.documentElement, { childList: true });
    observer.observe(document.body, { childList: true });
  }
  observeHost();

  dispose = () => {
    observer.disconnect();
    stopFeatures?.();
    stopConfig();
    app.unmount();
    host.remove();
    dispose = undefined;
  };
}

if (window.top === window && (supported || localDev)) {
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    document.removeEventListener('DOMContentLoaded', mount);
    dispose?.();
  });
}
