import type { CurrentUser } from '../domain/ticket'

// Disponibiliza req.user (preenchido por requireAuth) com tipo forte,
// evitando `any` nas rotas (G2).
declare global {
  namespace Express {
    interface Request {
      user: CurrentUser
    }
  }
}
