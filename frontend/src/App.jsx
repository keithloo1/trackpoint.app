import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { supabase } from './supabaseClient';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/DashboardPage';
import ClientDashboard from './pages/ClientDashboard';
import StudioCheckIn from './pages/StudioCheckIn';
import PublicTrialPage from './pages/PublicTrialPage';

function BrandHeadManager() {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname || '/';
    const isClientApp = path.startsWith('/client/') || path.startsWith('/checkin') || path.startsWith('/trial');
    const head = document.head;

    head.querySelectorAll('[data-brand-head="true"]').forEach((el) => el.remove());

    const addLink = (rel, href, extra = {}) => {
      const el = document.createElement('link');
      el.rel = rel;
      el.href = href;
      el.setAttribute('data-brand-head', 'true');
      Object.entries(extra).forEach(([k, v]) => el.setAttribute(k, v));
      head.appendChild(el);
    };

    const addMeta = (name, content) => {
      const el = document.createElement('meta');
      el.name = name;
      el.content = content;
      el.setAttribute('data-brand-head', 'true');
      head.appendChild(el);
    };

    if (isClientApp) {
      document.title = 'The Backyard Muay Thai • BKYD';
      addLink('apple-touch-icon', '/bkyd-apple-touch-icon.png', { sizes: '180x180' });
      addLink('icon', '/bkyd-favicon-32.png', { type: 'image/png', sizes: '32x32' });
      addLink('icon', '/bkyd-favicon-64.png', { type: 'image/png', sizes: '64x64' });
      addMeta('apple-mobile-web-app-title', 'BKYD');
      addMeta('apple-mobile-web-app-status-bar-style', 'black-translucent');

      const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (isLocal) {
        const origin = window.location.origin;
        const localManifest = {
          id: path,
          name: 'The Backyard Muay Thai',
          short_name: 'BKYD',
          description: 'The Backyard Muay Thai Member Portal & Class Booking',
          start_url: origin + path,
          scope: origin + '/',
          display: 'standalone',
          background_color: '#FFFFFF',
          theme_color: '#0B4550',
          icons: [
            { src: origin + '/bkyd-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: origin + '/bkyd-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
          ]
        };
        addLink('manifest', 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(localManifest)));
      } else {
        addLink('manifest', '/api/manifest.webmanifest?start=' + encodeURIComponent(path));
      }
    } else {
      document.title = 'TrackPoint.app';
      addLink('apple-touch-icon', '/apple-touch-icon.png', { sizes: '180x180' });
      addLink('icon', '/favicon-32x32.png', { type: 'image/png', sizes: '32x32' });
      addLink('icon', '/favicon.png', { type: 'image/png' });
      addMeta('apple-mobile-web-app-title', 'TrackPoint');
      addMeta('apple-mobile-web-app-status-bar-style', 'default');
      addLink('manifest', '/site.webmanifest');
    }
  }, [location.pathname]);

  return null;
}

function RootRedirect({ session }) {
  if (session) return <Navigate to="/dashboard" replace />;

  // Fallback for members who saved an older Home Screen shortcut pointing to "/"
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true;
  let savedClientId = null;
  try {
    savedClientId = localStorage.getItem('last_bkyd_client_id');
  } catch (e) {}

  if (isStandalone && savedClientId) {
    return <Navigate to={`/client/${savedClientId}`} replace />;
  }

  return <Navigate to="/login" replace />;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  useEffect(() => {
    // 1. Check if a user is already logged in when the app first loads
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setIsCheckingAuth(false);
    });

    // 2. Listen for any login or logout events in real-time
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    // Cleanup the listener when the app closes
    return () => subscription.unsubscribe();
  }, []);

  const authLoadingScreen = (
    <div className="min-h-screen bg-[#F9F7F2] flex items-center justify-center text-[#0B4550] font-medium text-xl">
      Loading TrackPoint...
    </div>
  );

  return (
    <Router>
      <BrandHeadManager />
      <div className="relative min-h-screen w-full">
        <Routes>

          {/* 🚦 TRAFFIC CONTROL: Route based on auth (or standalone client fallback) */}
          <Route path="/" element={isCheckingAuth ? authLoadingScreen : <RootRedirect session={session} />} />

          {/* 🚪 THE FRONT DOOR: Only accessible if you are NOT logged in */}
          <Route path="/login" element={isCheckingAuth ? authLoadingScreen : (!session ? <LoginPage /> : <Navigate to="/dashboard" />)} />

          {/* 🏋️ TRAINER HQ: Only accessible if you ARE logged in */}
          <Route path="/dashboard" element={isCheckingAuth ? authLoadingScreen : (session ? <Dashboard session={session} /> : <Navigate to="/login" />)} />

          {/* 📱 CLIENT PORTAL: Public route — loads immediately without waiting for coach auth */}
          <Route path="/client/:clientId" element={<ClientDashboard />} />

          {/* 🥊 FRONT-DESK STUDIO CHECK-IN: Scanned by members via QR Code (supports per-gym slug) */}
          <Route path="/checkin" element={<StudioCheckIn />} />
          <Route path="/checkin/:gymSlug" element={<StudioCheckIn />} />

          {/* 🥋 PUBLIC IG BIO TRIAL BOOKING PAGE (supports per-gym slug) */}
          <Route path="/trial" element={<PublicTrialPage />} />
          <Route path="/trial/:gymSlug" element={<PublicTrialPage />} />

        </Routes>
      </div>
    </Router>
  );
}
