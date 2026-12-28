import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { env } from '../config/env'
import { HttpError } from '../domain/errors'
import { CurrentUser } from '../domain/ticket'
import { AttachmentRepository } from '../repositories/attachment-repository'
import { TicketService } from './ticket-service'

const MAX_SIZE = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'application/pdf', 'text/plain']

// Dados simples vindos da rota; o parsing do multipart fica no http (G6).
type UploadInput = {
  buffer: Buffer
  originalName: string
  size: number
  mimeType: string
}

export class AttachmentService {
  constructor(
    private attachments: AttachmentRepository,
    private tickets: TicketService,
  ) {}

  async upload(user: CurrentUser, ticketId: string, file: UploadInput | undefined) {
    await this.tickets.getById(user, ticketId)

    if (!file) {
      throw new HttpError(422, 'validation_error', 'Envie o arquivo no campo file')
    }
    if (file.size > MAX_SIZE) {
      throw new HttpError(413, 'file_too_large', 'O arquivo pode ter no máximo 5 MB')
    }
    if (!ALLOWED_TYPES.includes(file.mimeType)) {
      throw new HttpError(415, 'unsupported_type', 'Tipo de arquivo não suportado')
    }

    fs.mkdirSync(env.uploadDir, { recursive: true })
    const storedName = crypto.randomUUID() + path.extname(file.originalName)
    fs.writeFileSync(path.join(env.uploadDir, storedName), file.buffer)

    return this.attachments.create({
      ticketId,
      uploaderId: user.id,
      originalName: file.originalName,
      storedName,
      mimeType: file.mimeType,
      sizeBytes: file.size,
    })
  }

  async getForDownload(user: CurrentUser, attachmentId: string) {
    const attachment = await this.attachments.findById(attachmentId)
    if (!attachment) {
      throw new HttpError(404, 'not_found', 'Anexo não encontrado')
    }
    try {
      await this.tickets.getById(user, attachment.ticketId)
    } catch {
      throw new HttpError(404, 'not_found', 'Anexo não encontrado')
    }
    return { attachment, filePath: path.join(env.uploadDir, attachment.storedName) }
  }
}
