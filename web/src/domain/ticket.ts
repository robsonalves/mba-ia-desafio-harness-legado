// G8: o front não importa nada de api/. Os tipos de domínio que ele precisa
// são declarados aqui, espelhando o contrato da API.
export type TicketStatus = 'open' | 'in_progress' | 'resolved'

export type TicketCategory = 'billing' | 'technical' | 'account' | 'other'

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent'

export type TriageStatus = 'pending' | 'done' | 'failed'
