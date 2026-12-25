import { useRef, useState } from 'react'
import { INFO_CONTENT, SAMPLE_TICKETS } from './data/simpulData'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { CategorySection } from './components/CategorySection'
import { FlowSection } from './components/FlowSection'
import { FaqSection } from './components/FaqSection'
import { Footer } from './components/Footer'
import { InfoDialog } from './components/InfoDialog'

export default function App() {
  const [modal, setModal] = useState(null)
  const ticketInputRef = useRef(null)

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
    setTimeout(() => {
      ticketInputRef.current?.focus()
    }, 300)
  }

  return (
    <>
      <Header onOpenInfo={openInfo} />
      <main>
        <Hero
          onOpenInfo={openInfo}
          onTrackTicket={handleTrackTicket}
          ticketInputRef={ticketInputRef}
        />
        <CategorySection onOpenInfo={openInfo} />
        <FlowSection />
        <FaqSection />
      </main>
      <Footer onOpenInfo={openInfo} onFocusTrack={handleFocusTrack} />
      <InfoDialog modal={modal} onClose={() => setModal(null)} />
    </>
  )
}
