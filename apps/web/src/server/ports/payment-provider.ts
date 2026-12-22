export type PaidPlan = 'basic' | 'plus';

export interface CheckoutInput {
  userId: string;
  email: string | null;
  customerId: string | null;
  plan: PaidPlan;
  /** When set, the first charge happens at this instant. */
  trialEndsAt: Date | null;
}

export interface PaymentProvider {
  createCheckout(input: CheckoutInput): Promise<{ url: string }>;
  createPortal(customerId: string): Promise<{ url: string }>;
}
