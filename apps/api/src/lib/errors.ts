/** Errors whose message is safe to show to end users. Anything else becomes a generic 500. */
export class HttpError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound = (what = "Resource") => new HttpError(404, "not_found", `${what} not found.`);
export const forbidden = () => new HttpError(403, "forbidden", "You do not have access to this resource.");
export const unauthorized = () => new HttpError(401, "unauthorized", "Please sign in to continue.");
