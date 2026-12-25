import { FLOW_STEPS } from '../data/simpulData'

export function FlowSection() {
  return (
    <section
      className="bg-surface py-[50px] md:py-[60px] lg:pt-[88px] lg:pb-[96px]"
      id="alur"
    >
      <div className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto md:grid md:grid-cols-[40%_1fr] gap-[6%]">
        <div className="mb-9 md:mb-0">
          <h2 className="text-[clamp(32px,2.8vw,48px)] font-bold tracking-[-0.04em] leading-[1.16] mb-6 md:mb-0">
            Alur Pelaporan
          </h2>
          <p className="mt-4 text-muted md:max-w-[350px] leading-[1.6]">
            Setiap laporan tercatat dalam sistem dengan nomor tiket, linimasa
            status yang terverifikasi, serta target respons awal yang terukur.
          </p>
        </div>
        <ol className="steps">
          {FLOW_STEPS.map((step) => (
            <li key={step.title}>
              <b>{step.title}</b>
              {step.desc}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
