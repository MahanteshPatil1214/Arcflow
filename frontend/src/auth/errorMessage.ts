/** Turn an unknown thrown value into a message safe to show in the UI. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'Something went wrong'
}
