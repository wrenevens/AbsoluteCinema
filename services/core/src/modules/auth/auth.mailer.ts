/** Test seam for auth unit tests. Production auth emails use the transactional outbox. */
export type AuthMailer = {
  sendEmailVerification(to: string, link: string): Promise<void>;
  sendPasswordReset(to: string, link: string): Promise<void>;
};
