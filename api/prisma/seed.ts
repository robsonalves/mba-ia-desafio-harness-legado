import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function upsertUser(email: string, name: string, password: string, role: 'admin' | 'agent' | 'customer') {
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { name, email, passwordHash: await bcrypt.hash(password, 10), role },
  })
}

async function ensureTicket(customerId: string, title: string, data: Parameters<typeof prisma.ticket.create>[0]['data']) {
  const existing = await prisma.ticket.findFirst({ where: { customerId, title } })
  if (existing) return existing
  return prisma.ticket.create({ data })
}

async function main() {
  const admin = await upsertUser('admin@balcao.dev', 'Admin', 'Admin@123', 'admin')
  const agent = await upsertUser('agente@balcao.dev', 'Ana Atendente', 'Agente@123', 'agent')
  const customer = await upsertUser('cliente@balcao.dev', 'Carlos Cliente', 'Cliente@123', 'customer')

  await ensureTicket(customer.id, 'Não consigo emitir a segunda via do boleto', {
    title: 'Não consigo emitir a segunda via do boleto',
    description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
    customerId: customer.id,
  })

  await ensureTicket(customer.id, 'Erro ao salvar o perfil', {
    title: 'Erro ao salvar o perfil',
    description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
    status: 'in_progress',
    category: 'technical',
    priority: 'medium',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
    },
  })

  await ensureTicket(customer.id, 'Dúvida sobre troca de senha', {
    title: 'Dúvida sobre troca de senha',
    description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
    status: 'resolved',
    category: 'account',
    priority: 'low',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [
        { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
        { authorId: customer.id, body: 'Obrigado!' },
      ],
    },
  })

  console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
