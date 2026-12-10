import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router';

import { Home } from '@/components/Home';
import { RoomPage } from '@/components/Room';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';

// The 3D stage is code-split so the HUD paints immediately.
const Stage3D = lazy(() => import('@/stage/Stage3D').then((m) => ({ default: m.Stage3D })));

export function App() {
  return (
    <HashRouter>
      <TooltipProvider>
        <div className="stage-fallback fixed inset-0 -z-20" aria-hidden="true" />
        <Suspense fallback={null}>
          <Stage3D />
        </Suspense>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/:roomId" element={<RoomPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster theme="dark" position="top-center" />
      </TooltipProvider>
    </HashRouter>
  );
}
