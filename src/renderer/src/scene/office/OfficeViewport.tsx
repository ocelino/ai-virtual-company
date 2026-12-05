import { Component, lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import './office3d.css';

const OfficeFloor = lazy(async () => ({
  default: (await import('./OfficeFloor')).OfficeFloor
}));
const Office3D = lazy(async () => ({
  default: (await import('./Office3D')).Office3D
}));

class Office3DErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <UnavailableOffice /> : this.props.children;
  }
}

function UnavailableOffice() {
  return (
    <>
      <OfficeFloor />
      <div role="status" className="office3d-notice">3D graphics unavailable. Showing the 2D office.</div>
    </>
  );
}

export function OfficeViewport() {
  const [show3D, setShow3D] = useState(() => localStorage.getItem('cth:office-view') === '3d');

  const [contextLost, setContextLost] = useState(false);
  const onContextLost = useCallback(() => setContextLost(true), []);

  function toggleView() {
    setContextLost(false);
    localStorage.setItem('cth:office-view', show3D ? '2d' : '3d');
    setShow3D(!show3D);
  }

  return (
    <div className="office-viewport">
      <Suspense fallback={<div role="status" className="office3d-notice">Loading office…</div>}>
        {show3D && (contextLost ? <UnavailableOffice /> : (
          <Office3DErrorBoundary><Office3D onContextLost={onContextLost} /></Office3DErrorBoundary>
        ))}
        {!show3D && <OfficeFloor />}
      </Suspense>
      <button type="button" className="office3d-control office3d-toggle" onClick={toggleView}>
        {show3D ? '2D office' : '3D office'}
      </button>
    </div>
  );
}
