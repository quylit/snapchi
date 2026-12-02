import './ui/styles.css';
import { createMailocketCore } from './core/store';
import { createMailocketUi } from './ui/appShell';

function bootstrapMailocket(): void {
  const root = document.getElementById('app');
  if (!root) return;

  const core = createMailocketCore();
  const ui = createMailocketUi(core);

  ui.mount(root);
  window.__SIM_STATE__ = ui.getSimState();
  window.__SIM_STEP__ = (deltaSeconds: number): void => {
    const snap = core.stepSimulation(deltaSeconds);
    ui.syncFromCore(snap);
    ui.advanceVisualFrame(deltaSeconds);
    window.__SIM_STATE__ = ui.getSimState();
  };

  core.subscribe((snapshot) => {
    ui.syncFromCore(snapshot);
    window.__SIM_STATE__ = ui.getSimState();
  });

  void core.init().then((snapshot) => {
    ui.syncFromCore(snapshot);
    window.__SIM_STATE__ = ui.getSimState();
  });
}

bootstrapMailocket();
