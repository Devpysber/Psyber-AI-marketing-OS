import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  private readonly client: Stripe | null;
  private readonly webhookSecret: string | undefined;
  readonly apiVersion = '2025-09-30.acacia' as Stripe.LatestApiVersion;

  constructor(private readonly config: ConfigService) {
    const key = config.get<string>('STRIPE_SECRET_KEY');
    this.client = key ? new Stripe(key, { apiVersion: this.apiVersion }) : null;
    this.webhookSecret = config.get<string>('STRIPE_WEBHOOK_SECRET');
  }

  get stripe(): Stripe {
    if (!this.client) throw new BadRequestException('stripe not configured');
    return this.client;
  }

  async ensureCustomer(args: {
    organizationId: string;
    email: string | null;
    name: string;
    existingCustomerId: string | null;
  }): Promise<string> {
    if (args.existingCustomerId) return args.existingCustomerId;
    const customer = await this.stripe.customers.create({
      email: args.email ?? undefined,
      name: args.name,
      metadata: { organizationId: args.organizationId },
    });
    return customer.id;
  }

  async createCheckoutSession(args: {
    customerId: string;
    priceId: string;
    successUrl: string;
    cancelUrl: string;
    organizationId: string;
    planId: string;
    couponId?: string;
  }): Promise<Stripe.Checkout.Session> {
    return this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: args.customerId,
      line_items: [{ price: args.priceId, quantity: 1 }],
      success_url: args.successUrl,
      cancel_url: args.cancelUrl,
      allow_promotion_codes: true,
      ...(args.couponId ? { discounts: [{ coupon: args.couponId }] } : {}),
      metadata: { organizationId: args.organizationId, planId: args.planId },
      subscription_data: {
        metadata: { organizationId: args.organizationId, planId: args.planId },
      },
    });
  }

  async createPortalSession(args: { customerId: string; returnUrl: string }): Promise<Stripe.BillingPortal.Session> {
    return this.stripe.billingPortal.sessions.create({
      customer: args.customerId,
      return_url: args.returnUrl,
    });
  }

  async cancelSubscriptionAtPeriodEnd(stripeSubId: string): Promise<Stripe.Subscription> {
    return this.stripe.subscriptions.update(stripeSubId, { cancel_at_period_end: true });
  }

  async resumeSubscription(stripeSubId: string): Promise<Stripe.Subscription> {
    return this.stripe.subscriptions.update(stripeSubId, { cancel_at_period_end: false });
  }

  async swapPrice(stripeSubId: string, newPriceId: string): Promise<Stripe.Subscription> {
    const sub = await this.stripe.subscriptions.retrieve(stripeSubId);
    const itemId = sub.items.data[0]?.id;
    if (!itemId) throw new BadRequestException('subscription has no line item');
    return this.stripe.subscriptions.update(stripeSubId, {
      items: [{ id: itemId, price: newPriceId }],
      proration_behavior: 'always_invoice',
    });
  }

  constructEvent(rawBody: string, signature: string): Stripe.Event {
    if (!this.webhookSecret) throw new BadRequestException('stripe webhook secret not configured');
    return this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
  }
}
