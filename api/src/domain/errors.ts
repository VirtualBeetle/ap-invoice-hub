export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, `${what} not found`);
export const forbidden = (why: string) => new AppError(403, why);
export const conflict = (why: string) => new AppError(409, why);
export const badRequest = (why: string) => new AppError(400, why);
