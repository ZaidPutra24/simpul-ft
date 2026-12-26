import { SubpageLayout } from './SubpageLayout'

export function WorkspaceLayout({ activeRoute, onNavigate, title, subtitle, actions, children }) {
  return (
    <SubpageLayout activeRoute={activeRoute} onNavigate={onNavigate}>
      <main className="py-8 sm:py-10 px-5 sm:px-8 lg:px-10">
        <div className="max-w-[1080px] mx-auto">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-6 mb-7 border-b border-line">
            <div>
              <h1 className="text-[30px] sm:text-[38px] font-extrabold tracking-[-0.035em] text-dark leading-[1.12]">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-2 text-[14.5px] text-muted leading-[1.6] max-w-[680px]">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
          </div>
          {children}
        </div>
      </main>
    </SubpageLayout>
  )
}
