import { Link } from 'react-router-dom'

export function Footer() {
  return (
    <footer className="no-imprimir mt-auto border-t border-border bg-surface">
      <div className="container-app flex flex-col gap-3 py-10 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="typo-eyebrow">ADOPASO</p>
          <p className="typo-meta mt-1">
            Asociación Dominicana de Caballos de Paso
          </p>
          <Link to="/nosotros" className="typo-meta mt-2 inline-block font-medium transition-colors hover:text-gold">
            Nosotros
          </Link>
        </div>
        <div className="flex flex-col items-start gap-1 md:items-end">
          <p className="typo-caption">
            Ranking Oficial {new Date().getFullYear()} · República Dominicana
          </p>
          <a
            href="https://www.facilapp.lat"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 typo-caption transition-colors hover:text-gold"
          >
            <img
              src="/logo-facilapp-mark.png"
              alt=""
              className="size-4 shrink-0 rounded-[3px] bg-white"
            />
            Desarrollada por FacilApp
          </a>
        </div>
      </div>
    </footer>
  )
}
