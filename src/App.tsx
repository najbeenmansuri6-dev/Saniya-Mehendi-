import { useEffect, useRef } from 'react';
import AdminApp from './AdminApp';
import { createOrvelApp } from './orvel';

function isAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return /^\/admin(\/|$)/.test(window.location.pathname);
}

function StorefrontMount() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    return createOrvelApp(el);
  }, []);

  return <div ref={containerRef} className="w-full h-full" />;
}

export default function App() {
  if (isAdminRoute()) {
    return <AdminApp />;
  }
  return <StorefrontMount />;
}
