import { useCallback, useEffect, useRef, useState } from 'react'
import { CategorySection } from './components/CategorySection'
import { FaqSection } from './components/FaqSection'
import { FlowSection } from './components/FlowSection'
import { Footer } from './components/Footer'
import { GuideDialog } from './components/GuideDialog'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { InfoDialog } from './components/InfoDialog'
import { EmptyState, LoadingState } from './components/StateViews'
import { SubpageLayout } from './components/SubpageLayout'
import { WorkspaceLayout } from './components/WorkspaceLayout'
import { useAuth } from './context/AuthContext'
import {
  canAccessDashboard,
  canAccessMediations,
  canAccessStaffAspirations,
  canAccessStaffReports,
  canManageContent,
  canManageUsers,
  getDefaultRouteForRoles,
} from './lib/constants'
import { AspirationPage } from './pages/AspirationPage'
import { DashboardPage } from './pages/DashboardPage'
import { InfoCenterPage } from './pages/InfoCenterPage'
import { LoginPage } from './pages/LoginPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { ReportPage } from './pages/ReportPage'
import { StaffAspirationsPage } from './pages/StaffAspirationsPage'
import { StaffContentPage } from './pages/StaffContentPage'
import { StaffMediationsPage } from './pages/StaffMediationsPage'
import { StaffReportsPage } from './pages/StaffReportsPage'
import { StudentPortalPage } from './pages/StudentPortalPage'
import { TrackReportPage } from './pages/TrackReportPage'
import { UsersAdminPage } from './pages/UsersAdminPage'

function parseHashLocation() {
  const raw = window.location.hash.replace(/^#/, '')
  if (!raw || !raw.startsWith('/')) {
    return { pathname: '/', searchParams: new URLSearchParams() }
  }
  const [pathPart, queryPart = ''] = raw.split('?')
  const normalized = pathPart.replace(/\/+$/, '') || '/'
  return { pathname: normalized, searchParams: new URLSearchParams(queryPart) }
}

function ForbiddenView({ route, onNavigate, roles }) {
  return (
    <WorkspaceLayout
      activeRoute={route}
      onNavigate={onNavigate}
      title="Akses Dibatasi"
      subtitle="Peran akun Anda tidak memiliki kewenangan untuk membuka halaman ini."
    >
      <EmptyState
        title="Halaman tidak tersedia untuk peran Anda"
        description="Gunakan menu di sebelah kiri untuk membuka layanan yang sesuai dengan hak akses akun Anda."
        action={
          <button
            type="button"
            onClick={() => onNavigate(getDefaultRouteForRoles(roles))}
            className="inline-flex items-center justify-center rounded bg-accent px-5 min-h-[44px] text-[14px] font-semibold text-dark hover:bg-accent-hover"
          >
            Buka Halaman Utama Akun
          </button>
        }
      />
    </WorkspaceLayout>
  )
}

export default function App() {
  const { isAuthenticated, isInitializing, roles } = useAuth()
  const [loc, setLoc] = useState(parseHashLocation)
  const [selectedCategory, setSelectedCategory] = useState(null)
  const [guideOpen, setGuideOpen] = useState(false)
  const ticketInputRef = useRef(null)

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHashLocation()
      setLoc(next)
      if (window.location.hash.startsWith('#/')) {
        window.scrollTo({ top: 0, behavior: 'auto' })
      }
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = useCallback((target) => {
    const nextHash = target === '/' ? '' : target.startsWith('/') ? `#${target}` : `#/${target}`
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash
    }
    const [pathPart, queryPart = ''] = (target || '/').split('?')
    const normalized = pathPart.replace(/\/+$/, '') || '/'
    setLoc({ pathname: normalized, searchParams: new URLSearchParams(queryPart) })
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const { pathname, searchParams } = loc

  const isWorkspaceRoute =
    pathname === '/portal' ||
    pathname === '/notifikasi' ||
    pathname.startsWith('/staff/') ||
    pathname.startsWith('/admin/')

  const requiresAuthRoute = isWorkspaceRoute || pathname === '/lapor'

  useEffect(() => {
    if (!isInitializing && requiresAuthRoute && !isAuthenticated) {
      const qs = searchParams.toString()
      const fullTarget = qs ? `${pathname}?${qs}` : pathname
      navigate(`/login?redirect=${encodeURIComponent(fullTarget)}`)
    }
  }, [isAuthenticated, isInitializing, navigate, pathname, requiresAuthRoute, searchParams])

  // Protected workspace pages
  if (isWorkspaceRoute) {
    if (isInitializing || !isAuthenticated) {
      return (
        <main className="min-h-screen bg-surface flex items-center justify-center p-6">
          <div className="w-full max-w-[420px]">
            <LoadingState label="Memeriksa sesi autentikasi..." />
          </div>
        </main>
      )
    }

    if (pathname === '/portal') {
      return <StudentPortalPage onNavigate={navigate} />
    }
    if (pathname === '/notifikasi') {
      return <NotificationsPage onNavigate={navigate} />
    }
    if (pathname === '/staff/laporan' || pathname.startsWith('/staff/laporan/')) {
      if (!canAccessStaffReports(roles)) {
        return <ForbiddenView route={pathname} onNavigate={navigate} roles={roles} />
      }
      const reportId = pathname.startsWith('/staff/laporan/')
        ? pathname.slice('/staff/laporan/'.length)
        : ''
      return <StaffReportsPage reportIdParam={reportId} onNavigate={navigate} />
    }
    if (pathname === '/staff/mediasi') {
      if (!canAccessMediations(roles)) {
        return <ForbiddenView route={pathname} onNavigate={navigate} roles={roles} />
      }
      return <StaffMediationsPage onNavigate={navigate} />
    }
    if (pathname === '/staff/aspirasi') {
      if (!canAccessStaffAspirations(roles)) {
        return <ForbiddenView route={pathname} onNavigate={navigate} roles={roles} />
      }
      return <StaffAspirationsPage onNavigate={navigate} />
    }
    if (pathname === '/staff/dashboard') {
      if (!canAccessDashboard(roles)) {
        return <ForbiddenView route={pathname} onNavigate={navigate} roles={roles} />
      }
      return <DashboardPage onNavigate={navigate} />
    }
    if (pathname === '/staff/konten') {
      if (!canManageContent(roles)) {
        return <ForbiddenView route={pathname} onNavigate={navigate} roles={roles} />
      }
      return <StaffContentPage onNavigate={navigate} />
    }
    if (pathname === '/admin/pengguna') {
      if (!canManageUsers(roles)) {
        return <ForbiddenView route={pathname} onNavigate={navigate} roles={roles} />
      }
      return <UsersAdminPage onNavigate={navigate} />
    }
  }

  // Public pages
  const isTrackRoute = pathname === '/lacak' || pathname.startsWith('/lacak/')
  const trackTicket = pathname.startsWith('/lacak/')
    ? pathname.slice('/lacak/'.length)
    : ''

  const handleStartCategoryReport = (categoryCode) => {
    setSelectedCategory(null)
    navigate(`/lapor?category=${encodeURIComponent(categoryCode)}`)
  }

  if (pathname === '/') {
    return (
      <>
        <Header onNavigate={navigate} onOpenGuide={() => setGuideOpen(true)} />
        <main>
          <Hero onNavigate={navigate} ticketInputRef={ticketInputRef} />
          <CategorySection onSelectCategory={setSelectedCategory} />
          <FlowSection />
          <FaqSection />
        </main>
        <Footer onNavigate={navigate} onOpenGuide={() => setGuideOpen(true)} />
        <InfoDialog
          category={selectedCategory}
          onClose={() => setSelectedCategory(null)}
          onStartReport={handleStartCategoryReport}
        />
        <GuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
      </>
    )
  }

  if (pathname === '/login') {
    return (
      <LoginPage
        onNavigate={navigate}
        redirectTo={searchParams.get('redirect') || ''}
      />
    )
  }

  if (pathname === '/lapor' && (isInitializing || !isAuthenticated)) {
    return (
      <main className="min-h-screen bg-surface flex items-center justify-center p-6">
        <div className="w-full max-w-[420px]">
          <LoadingState label="Mengarahkan ke halaman masuk..." />
        </div>
      </main>
    )
  }

  const isKnownSubpage =
    pathname === '/lapor' ||
    isTrackRoute ||
    pathname === '/aspirasi' ||
    pathname === '/informasi'

  return (
    <SubpageLayout activeRoute={pathname} onNavigate={navigate}>
      {pathname === '/lapor' && (
        <ReportPage
          onNavigate={navigate}
          initialCategory={searchParams.get('category') || ''}
        />
      )}

      {isTrackRoute && (
        <TrackReportPage ticketParam={trackTicket} onNavigate={navigate} />
      )}

      {pathname === '/aspirasi' && <AspirationPage onNavigate={navigate} />}

      {pathname === '/informasi' && (
        <InfoCenterPage
          onNavigate={navigate}
          initialCode={searchParams.get('code') || 'panduan'}
        />
      )}

      {!isKnownSubpage && (
        <main className="py-12 px-4 sm:px-8">
          <div className="max-w-[680px] mx-auto">
            <EmptyState
              title="Halaman tidak ditemukan"
              description="Tautan yang Anda buka tidak tersedia pada layanan SIMPUL FT."
              action={
                <button
                  type="button"
                  onClick={() => navigate(isAuthenticated ? getDefaultRouteForRoles(roles) : '/')}
                  className="inline-flex items-center justify-center rounded bg-accent px-5 min-h-[44px] text-[14px] font-semibold text-dark hover:bg-accent-hover transition-colors"
                >
                  {isAuthenticated ? 'Kembali ke Dashboard' : 'Kembali ke Beranda'}
                </button>
              }
            />
          </div>
        </main>
      )}
    </SubpageLayout>
  )
}
