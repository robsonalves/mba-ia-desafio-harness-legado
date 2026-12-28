// Regras de arquitetura G4, G6, G7, G8, G9 e a regra própria G11.
// tsPreCompilationDeps:true faz o cruiser enxergar imports só de tipo (G6/G8).
module.exports = {
  forbidden: [
    {
      name: 'G4',
      comment: 'http não pode falar com @prisma/client nem com repositories; use os services.',
      severity: 'error',
      from: { path: '^api/src/http/' },
      to: { path: ['node_modules/@prisma/client', '^api/src/repositories/'] },
    },
    {
      name: 'G6',
      comment: 'services não conhecem express, multer nem http (inclusive import de tipo).',
      severity: 'error',
      from: { path: '^api/src/services/' },
      to: { path: ['node_modules/express', 'node_modules/multer', '^api/src/http/'] },
    },
    {
      name: 'G7',
      comment: 'o pacote openai só pode ser importado em api/src/integrations/.',
      severity: 'error',
      from: { path: '^api/src/', pathNot: '^api/src/integrations/' },
      to: { path: 'node_modules/openai' },
    },
    {
      name: 'G8',
      comment: 'o front não importa nada de api/ (inclusive import de tipo).',
      severity: 'error',
      from: { path: '^web/' },
      to: { path: '^api/' },
    },
    {
      name: 'G9',
      comment: 'sem import circular.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'G11',
      comment: 'domain é a camada mais baixa: não importa http, services, repositories, integrations nem jobs.',
      severity: 'error',
      from: { path: '^api/src/domain/' },
      to: { path: ['^api/src/http/', '^api/src/services/', '^api/src/repositories/', '^api/src/integrations/', '^api/src/jobs/'] },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    doNotFollow: { path: 'node_modules' },
    exclude: { path: 'node_modules' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
  },
}
