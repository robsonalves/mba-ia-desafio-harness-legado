// G6: o erro de domínio vive aqui, fora do http, para que os services possam
// lançá-lo sem conhecer o Express.
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}
