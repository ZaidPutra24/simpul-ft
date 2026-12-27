import { SubpageLayout } from './SubpageLayout'

export function WorkspaceLayout({ activeRoute, onNavigate, title, subtitle, actions, children }) {
  return (
    <SubpageLayout activeRoute={activeRoute} onNavigate={onNavigate}>
      <main className="py-6 sm:py-10 px-4 sm:px-8">
        <div className="max-w-[1360px] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 mb-6 border-b border-line">
            <div className="min-w-0 flex-1">
              <h1 className="text-[24px] sm:text-[34px] lg:text-[38px] font-extrabold tracking-[-0.035em] text-dark leading-[1.15] break-words">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-2 text-[14.5px] text-muted leading-[1.6]">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
          </div>
          {children}
        </div>
      </main>
    </SubpageLayout>
  )
}
