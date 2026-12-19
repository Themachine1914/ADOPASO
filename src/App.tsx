import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthProvider } from './lib/auth'
import { AdminCategoria } from './pages/admin/AdminCategoria'
import { AdminCaptura } from './pages/admin/AdminCaptura'
import { AdminCompetencia } from './pages/admin/AdminCompetencia'
import { AdminCompetencias } from './pages/admin/AdminCompetencias'
import { AdminResultados } from './pages/admin/AdminResultados'
import { AdminSimulacion } from './pages/admin/AdminSimulacion'
import { AdminGranCampeonato } from './pages/admin/AdminGranCampeonato'
import { AdminGuia } from './pages/admin/AdminGuia'
import { AdminDirectiva } from './pages/admin/AdminDirectiva'
import { AdminInicio } from './pages/admin/AdminInicio'
import { AdminLayout } from './pages/admin/AdminLayout'
import { AdminLogin } from './pages/admin/AdminLogin'
import { AdminNuevaClave } from './pages/admin/AdminNuevaClave'
import { AdminJuzgamiento } from './pages/admin/AdminJuzgamiento'
import { AdminJuzgamientoSala } from './pages/admin/AdminJuzgamientoSala'
import { AdminUsuarios } from './pages/admin/AdminUsuarios'
import { Competitions } from './pages/Competitions'
import { EnVivo } from './pages/EnVivo'
import { Home } from './pages/Home'
import { HorseDetail } from './pages/HorseDetail'
import { PersonaDetalle } from './pages/PersonaDetalle'
import { Pista } from './pages/Pista'
import { Horses } from './pages/Horses'
import { Nosotros } from './pages/Nosotros'
import { Ranking } from './pages/Ranking'
import { ReproductorDetalle } from './pages/ReproductorDetalle'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="ranking" element={<Ranking />} />
            <Route path="reproductor/:id" element={<ReproductorDetalle />} />
            <Route path="caballos" element={<Horses />} />
            <Route path="caballo/:id" element={<HorseDetail />} />
            <Route path="competencias" element={<Competitions />} />
            <Route path="en-vivo" element={<EnVivo />} />
            <Route path="nosotros" element={<Nosotros />} />
            <Route path="persona/:rol/:nombre" element={<PersonaDetalle />} />
          </Route>

          {/* Pantalla grande para proyectar en la competencia, sin menú */}
          <Route path="en-vivo/pantalla" element={<EnVivo pantalla />} />

          {/* Jueces, pre-pista y mesa técnica entran con el código de la competencia */}
          <Route path="pista" element={<Pista />} />
          <Route path="pista/:codigo" element={<Pista />} />

          {/* Módulo de administración: no está enlazado en el menú público */}
          <Route path="admin/login" element={<AdminLogin />} />
          <Route path="admin/nueva-clave" element={<AdminNuevaClave />} />
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<AdminInicio />} />
            <Route path="usuarios" element={<AdminUsuarios />} />
            <Route path="directiva" element={<AdminDirectiva />} />
            <Route path="guia" element={<AdminGuia />} />
            <Route path="competencias" element={<AdminCompetencias />} />
            <Route path="gran-campeonato" element={<AdminGranCampeonato />} />
            <Route path="competencias/:id" element={<AdminCompetencia />} />
            <Route path="competencias/:id/captura/:claseId" element={<AdminCaptura />} />
            <Route path="competencias/:id/resultados/:claseId" element={<AdminResultados />} />
            <Route path="competencias/:id/simulacion" element={<AdminSimulacion />} />
            <Route path="juzgamiento" element={<AdminJuzgamiento />} />
            <Route path="juzgamiento/:id" element={<AdminJuzgamientoSala />} />
            <Route path=":slug" element={<AdminCategoria />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
