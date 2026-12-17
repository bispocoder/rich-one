/**
 * Temas sazonais. O tema de Natal liga sozinho de 1º de dezembro a 6 de janeiro
 * (Dia de Reis) e desliga depois, sem precisar de novo deploy.
 * Para forçar: ?tema=natal ou ?tema=padrao na URL (fica salvo no navegador).
 */
export type Season = 'natal' | null

export function currentSeason(now = new Date()): Season {
  try {
    const forced = new URLSearchParams(window.location.search).get('tema')
    if (forced) localStorage.setItem('richone.tema', forced)
    const saved = localStorage.getItem('richone.tema')
    if (saved === 'natal') return 'natal'
    if (saved === 'padrao') return null
  } catch { /* navegação privada */ }
  const m = now.getMonth() + 1
  const d = now.getDate()
  return m === 12 || (m === 1 && d <= 6) ? 'natal' : null
}

export const SEASON = currentSeason()
if (SEASON) document.documentElement.dataset.season = SEASON
