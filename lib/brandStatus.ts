/** New brands arrive as PENDING_REVIEW; PENDING and VERIFIED also wait for the admin's approval. */
export function awaitsApproval(status: string): boolean {
  return status === 'PENDING_REVIEW' || status === 'PENDING' || status === 'VERIFIED'
}
