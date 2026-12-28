import { userRepository } from '../repositories/user-repository'
import { ticketRepository } from '../repositories/ticket-repository'
import { replyRepository } from '../repositories/reply-repository'
import { attachmentRepository } from '../repositories/attachment-repository'
import { statsRepository } from '../repositories/stats-repository'
import { healthRepository } from '../repositories/health-repository'
import { AuthService } from './auth-service'
import { TicketService } from './ticket-service'
import { AttachmentService } from './attachment-service'
import { StatsService } from './stats-service'
import { HealthService } from './health-service'
import { SuggestionService } from './suggestion-service'

// Composição: liga repositórios a serviços num único ponto, para que as
// rotas (http) só conheçam serviços e nunca os repositórios (G4).
export const authService = new AuthService(userRepository)
export const ticketService = new TicketService(ticketRepository, replyRepository)
export const attachmentService = new AttachmentService(attachmentRepository, ticketService)
export const statsService = new StatsService(statsRepository)
export const healthService = new HealthService(healthRepository)
export const suggestionService = new SuggestionService(ticketService, userRepository)
