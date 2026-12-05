import { Component, lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import './office3d.css';

const OfficeFloor = lazy(async () => ({
  default: (await import('./OfficeFloor')).OfficeFloor,
}));
const Office3D = lazy(async () => ({
  default: (await import('./Office3D')).Office3D,
}));
const VIEW_KEY = 'cth:office-view';

class Office3DErrorBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function initialView() {
  try { return localStorage.getItem(VIEW_KEY) !== '2d'; }
  catch { return true; }
}

export function OfficeViewport({ toggleHost }: { toggleHost?: HTMLElement | null }) {
  const { t } = useTranslation();
  const [prefer3D, setPrefer3D] = useState(initialView);
  const [contextLost, setContextLost] = useState(false);
  const onContextLost = useCallback(() => setContextLost(true), []);
  const show3D = prefer3D && !contextLost;

  function chooseView(use3D: boolean) {
    setContextLost(false);
    setPrefer3D(use3D);
    try { localStorage.setItem(VIEW_KEY, use3D ? '3d' : '2d'); }
    catch { /* The toggle still works for this window. */ }
  }

  const toggle = (
    <button type="button"
      className={toggleHost ? 'office3d-control office3d-titlebar-toggle cth-titlebar-nodrag' : 'office3d-control office3d-toggle'}
      onClick={() => chooseView(!show3D)}>
      {show3D ? t('office3d.use2D', '2D office') : contextLost ? t('office3d.retry', 'Retry 3D') : t('office3d.use3D', '3D office')}
    </button>
  );
  return (
    <div className="office-viewport">
      <Suspense fallback={<div role="status" className="office3d-notice">{t('office3d.loading', 'Loading office…')}</div>}>
        {show3D ? (
          <Office3DErrorBoundary onError={onContextLost}><Office3D onContextLost={onContextLost} /></Office3DErrorBoundary>
        ) : <OfficeFloor />}
      </Suspense>
      {contextLost && (
        <div className="office3d-notice office3d-fallback">
          <span role="status">{t('office3d.fallback', '3D graphics unavailable. Showing the 2D office.')}</span>
          <button type="button" className="office3d-control" onClick={() => chooseView(false)}>
            {t('office3d.keep2D', 'Keep 2D')}
          </button>
        </div>
      )}
      {toggleHost ? createPortal(toggle, toggleHost) : toggle}
    </div>
  );
}
