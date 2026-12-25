import { useCallback, useEffect, useRef, useState } from 'react'
import { INFO_CONTENT, SAMPLE_TICKETS } from './data/simpulData'
import { Header } from './components/Header'
import { SubpageHeader } from './components/SubpageHeader'
import { Hero } from './components/Hero'
import { CategorySection } from './components/CategorySection'
import { FlowSection } from './components/FlowSection'
import { FaqSection } from './components/FaqSection'
import { Footer } from './components/Footer'
import { InfoDialog } from './components/InfoDialog'
import { ReportPage } from './pages/ReportPage'
import { AspirationPage } from './pages/AspirationPage'
import { LoginPage } from './pages/LoginPage'

const APP_ROUTES = new Set(['/', '/lapor', '/aspirasi', '/login'])

function getRouteFromHash() {
  const raw = window.location.hash.replace(/^#/, '')
  if (APP_ROUTES.has(raw)) return raw
  return '/'
}

export default function App() {
  const [route, setRoute] = useState(getRouteFromHash)
  const [modal, setModal] = useState(null)
  const ticketInputRef = useRef(null)

  useEffect(() => {
    const onHashChange = () => {
      const next = window.location.hash.replace(/^#/, '')
      if (APP_ROUTES.has(next)) {
        setRoute(next)
        window.scrollTo({ top: 0, behavior: 'auto' })
      } else if (!next) {
        setRoute('/')
      }
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = useCallback((targetRoute) => {
    setRoute(targetRoute)
    window.location.hash = targetRoute === '/' ? '' : targetRoute
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const openInfo = (key) => {
    const content = INFO_CONTENT[key]
    if (!content) return
    setModal({
      type: 'info',
      wide: false,
      title: content.title,
      intro: content.intro,
      list: content.list,
    })
  }

  const handleTrackTicket = (rawCode) => {
    const ticketKey = rawCode.trim().toUpperCase()
    if (!ticketKey) {
      setModal({
        type: 'track-empty',
        wide: true,
        title: 'Lacak Status Laporan',
        message:
          'Silakan masukkan nomor tiket terlebih dahulu untuk melacak status laporan Anda.',
      })
      return
    }

    const data = SAMPLE_TICKETS[ticketKey]
    if (!data) {
      setModal({
        type: 'track-not-found',
        wide: true,
        title: 'Tiket Tidak Ditemukan',
        ticketKey,
      })
      return
    }

    setModal({
      type: 'track-found',
      wide: true,
      title: data.judul,
      ticketKey,
      data,
    })
  }

  const handleFocusTrack = () => {
    if (route !== '/') {
      navigate('/')
      setTimeout(() => ticketInputRef.current?.focus(), 350)
      return
    }
    setTimeout(() => ticketInputRef.current?.focus(), 300)
  }

  return (
    <>
      {route === '/' ? (
        <Header onOpenInfo={openInfo} onNavigate={navigate} />
      ) : (
        <SubpageHeader activeRoute={route} onNavigate={navigate} />
      )}

      {route === '/lapor' && <ReportPage onNavigate={navigate} />}
      {route === '/aspirasi' && <AspirationPage onNavigate={navigate} />}
      {route === '/login' && <LoginPage onNavigate={navigate} />}

      {route === '/' && (
        <main>
          <Hero
            onNavigate={navigate}
            onTrackTicket={handleTrackTicket}
            ticketInputRef={ticketInputRef}
          />
          <CategorySection onOpenInfo={openInfo} />
          <FlowSection />
          <FaqSection />
        </main>
      )}

      <Footer
        onOpenInfo={openInfo}
        onFocusTrack={handleFocusTrack}
        onNavigate={navigate}
      />
      <InfoDialog modal={modal} onClose={() => setModal(null)} />
    </>
  )
}
