import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  InvoiceStatus,
  PaymentStatus,
  type Prisma,
  SubscriptionStatus,
  SystemRole,
} from '@prisma/client';
import type Stripe from 'stripe';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { PlansService } from './plans.service';
import { StripeService } from './stripe.service';
import { UsageService } from './usage.service';
import type { ChangePlanDto, PortalSessionDto, StartCheckoutDto } from './dto/checkout.dto';
import type {
  CheckoutResponseDto,
  InvoiceDto,
  PortalResponseDto,
  SubscriptionDto,
} from './dto/response.dto';

const ADMIN_ROLES = [SystemRole.OWNER, SystemRole.ADMIN];

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly plans: PlansService,
    private readonly usage: UsageService,
  ) {}

  // ---------- SUBSCRIPTION ----------
  async getCurrent(actor: AuthenticatedUser): Promise<SubscriptionDto | null> {
    const sub = await this.prisma.subscription.findFirst({
      where: { organizationId: actor.organizationId, deletedAt: null },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
    return sub ? this.toSubscriptionDto(sub) : null;
  }

  async startCheckout(dto: StartCheckoutDto, actor: AuthenticatedUser): Promise<CheckoutResponseDto> {
    this.assertRole(actor, ADMIN_ROLES);
    const org = await this.loadOrg(actor.organizationId);
    const plan = await this.prisma.plan.findUnique({ where: { id: dto.planId } });
    if (!plan || !plan.isActive) throw new BadRequestException('plan invalid');
    if (!plan.stripePriceId) throw new BadRequestException('plan not configured for Stripe checkout');

    const existing = await this.prisma.subscription.findFirst({
      where: { organizationId: actor.organizationId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    const customerId = await this.stripe.ensureCustomer({
      organizationId: actor.organizationId,
      email: org.billingEmail,
      name: org.name,
      existingCustomerId: existing?.externalCustomerId ?? null,
    });

    const session = await this.stripe.createCheckoutSession({
      customerId,
      priceId: plan.stripePriceId,
      successUrl: dto.successUrl,
      cancelUrl: dto.cancelUrl,
      organizationId: actor.organizationId,
      planId: plan.id,
      couponId: dto.couponId,
    });

    if (!existing) {
      await this.prisma.subscription.create({
        data: {
          organizationId: actor.organizationId,
          planId: plan.id,
          status: SubscriptionStatus.TRIALING,
          externalCustomerId: customerId,
          stripeCheckoutId: session.id,
        },
      });
    } else if (!existing.externalCustomerId) {
      await this.prisma.subscription.update({
        where: { id: existing.id },
        data: { externalCustomerId: customerId, stripeCheckoutId: session.id },
      });
    }

    return { url: session.url ?? '', sessionId: session.id };
  }

  async changePlan(dto: ChangePlanDto, actor: AuthenticatedUser): Promise<SubscriptionDto> {
    this.assertRole(actor, ADMIN_ROLES);
    const sub = await this.requireActiveSub(actor.organizationId);
    if (!sub.externalSubId) throw new BadRequestException('subscription not linked to Stripe');
    const plan = await this.prisma.plan.findUnique({ where: { id: dto.planId } });
    if (!plan?.stripePriceId) throw new BadRequestException('target plan missing Stripe price');

    await this.stripe.swapPrice(sub.externalSubId, plan.stripePriceId);
    const updated = await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { planId: plan.id },
      include: { plan: true },
    });
    return this.toSubscriptionDto(updated);
  }

  async cancel(actor: AuthenticatedUser): Promise<SubscriptionDto> {
    this.assertRole(actor, ADMIN_ROLES);
    const sub = await this.requireActiveSub(actor.organizationId);
    if (!sub.externalSubId) throw new BadRequestException('subscription not linked to Stripe');
    await this.stripe.cancelSubscriptionAtPeriodEnd(sub.externalSubId);
    const updated = await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: true },
      include: { plan: true },
    });
    return this.toSubscriptionDto(updated);
  }

  async resume(actor: AuthenticatedUser): Promise<SubscriptionDto> {
    this.assertRole(actor, ADMIN_ROLES);
    const sub = await this.requireActiveSub(actor.organizationId);
    if (!sub.externalSubId) throw new BadRequestException('subscription not linked to Stripe');
    await this.stripe.resumeSubscription(sub.externalSubId);
    const updated = await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { cancelAtPeriodEnd: false },
      include: { plan: true },
    });
    return this.toSubscriptionDto(updated);
  }

  async portal(dto: PortalSessionDto, actor: AuthenticatedUser): Promise<PortalResponseDto> {
    this.assertRole(actor, ADMIN_ROLES);
    const sub = await this.requireActiveSub(actor.organizationId);
    if (!sub.externalCustomerId) throw new BadRequestException('no Stripe customer');
    const session = await this.stripe.createPortalSession({
      customerId: sub.externalCustomerId,
      returnUrl: dto.returnUrl,
    });
    return { url: session.url };
  }

  // ---------- INVOICES ----------
  async listInvoices(actor: AuthenticatedUser): Promise<InvoiceDto[]> {
    const rows = await this.prisma.invoice.findMany({
      where: { organizationId: actor.organizationId },
      orderBy: { issuedAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => this.toInvoiceDto(r));
  }

  // ---------- WEBHOOK HANDLER ----------
  async handleWebhook(rawBody: string, signature: string): Promise<{ received: true; type: string }> {
    const event = this.stripe.constructEvent(rawBody, signature);
    this.logger.log(`stripe webhook ${event.type}`);
    try {
      switch (event.type) {
        case 'checkout.session.completed':
          await this.onCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
          break;
        case 'customer.subscription.created':
        case 'customer.subscription.updated':
          await this.onSubscriptionUpdate(event.data.object as Stripe.Subscription);
          break;
        case 'customer.subscription.deleted':
          await this.onSubscriptionDeleted(event.data.object as Stripe.Subscription);
          break;
        case 'invoice.created':
        case 'invoice.updated':
        case 'invoice.finalized':
        case 'invoice.payment_succeeded':
        case 'invoice.payment_failed':
        case 'invoice.voided':
          await this.onInvoiceEvent(event.data.object as Stripe.Invoice, event.type);
          break;
        case 'payment_intent.succeeded':
          await this.onPaymentSucceeded(event.data.object as Stripe.PaymentIntent);
          break;
        default:
          // ignore
          break;
      }
    } catch (err) {
      this.logger.error(`webhook ${event.type} failed: ${(err as Error).message}`);
      throw err;
    }
    return { received: true, type: event.type };
  }

  // ---------- internal event handlers ----------
  private async onCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const organizationId = session.metadata?.organizationId;
    const planId = session.metadata?.planId;
    if (!organizationId || !planId) return;
    const customerId = (session.customer as string) ?? null;
    const subscriptionId = (session.subscription as string) ?? null;
    if (!customerId || !subscriptionId) return;

    const existing = await this.prisma.subscription.findFirst({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (existing) {
      await this.prisma.subscription.update({
        where: { id: existing.id },
        data: {
          planId,
          externalCustomerId: customerId,
          externalSubId: subscriptionId,
          stripeCheckoutId: session.id,
          status: SubscriptionStatus.ACTIVE,
        },
      });
    } else {
      await this.prisma.subscription.create({
        data: {
          organizationId,
          planId,
          externalCustomerId: customerId,
          externalSubId: subscriptionId,
          stripeCheckoutId: session.id,
          status: SubscriptionStatus.ACTIVE,
        },
      });
    }
  }

  private async onSubscriptionUpdate(stripeSub: Stripe.Subscription): Promise<void> {
    const organizationId = stripeSub.metadata?.organizationId;
    if (!organizationId) return;
    const status = this.mapStripeStatus(stripeSub.status);

    const sub = await this.prisma.subscription.findFirst({
      where: { OR: [{ externalSubId: stripeSub.id }, { organizationId }], deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!sub) return;

    const data: Prisma.SubscriptionUpdateInput = {
      status,
      externalSubId: stripeSub.id,
      currentPeriodStart: new Date(stripeSub.current_period_start * 1000),
      currentPeriodEnd: new Date(stripeSub.current_period_end * 1000),
      cancelAtPeriodEnd: stripeSub.cancel_at_period_end,
      canceledAt: stripeSub.canceled_at ? new Date(stripeSub.canceled_at * 1000) : null,
      trialEndsAt: stripeSub.trial_end ? new Date(stripeSub.trial_end * 1000) : null,
    };
    await this.prisma.subscription.update({ where: { id: sub.id }, data });

    const becameActive = status === SubscriptionStatus.ACTIVE && sub.status !== SubscriptionStatus.ACTIVE;
    const renewed =
      sub.currentPeriodStart &&
      stripeSub.current_period_start * 1000 > sub.currentPeriodStart.getTime();
    if (becameActive || renewed) {
      await this.usage.refillForNewPeriod(sub.id);
    }
  }

  private async onSubscriptionDeleted(stripeSub: Stripe.Subscription): Promise<void> {
    const sub = await this.prisma.subscription.findFirst({
      where: { externalSubId: stripeSub.id, deletedAt: null },
    });
    if (!sub) return;
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: SubscriptionStatus.CANCELED,
        canceledAt: new Date(),
      },
    });
  }

  private async onInvoiceEvent(invoice: Stripe.Invoice, type: string): Promise<void> {
    const orgId = invoice.metadata?.organizationId ?? (await this.lookupOrgByCustomer(invoice.customer as string));
    if (!orgId) return;
    const subscription = invoice.subscription
      ? await this.prisma.subscription.findFirst({ where: { externalSubId: invoice.subscription as string } })
      : null;
    const status = this.mapInvoiceStatus(invoice.status, type);

    await this.prisma.invoice.upsert({
      where: { stripeInvoiceId: invoice.id },
      create: {
        organizationId: orgId,
        subscriptionId: subscription?.id ?? null,
        stripeInvoiceId: invoice.id,
        number: invoice.number ?? null,
        status,
        amountDueCents: invoice.amount_due,
        amountPaidCents: invoice.amount_paid,
        amountRemainingCents: invoice.amount_remaining,
        currency: invoice.currency?.toUpperCase() ?? 'USD',
        hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
        pdfUrl: invoice.invoice_pdf ?? null,
        periodStart: invoice.period_start ? new Date(invoice.period_start * 1000) : null,
        periodEnd: invoice.period_end ? new Date(invoice.period_end * 1000) : null,
        issuedAt: invoice.created ? new Date(invoice.created * 1000) : null,
        paidAt:
          status === InvoiceStatus.PAID && invoice.status_transitions?.paid_at
            ? new Date(invoice.status_transitions.paid_at * 1000)
            : null,
      },
      update: {
        subscriptionId: subscription?.id ?? null,
        number: invoice.number ?? undefined,
        status,
        amountDueCents: invoice.amount_due,
        amountPaidCents: invoice.amount_paid,
        amountRemainingCents: invoice.amount_remaining,
        hostedInvoiceUrl: invoice.hosted_invoice_url ?? undefined,
        pdfUrl: invoice.invoice_pdf ?? undefined,
        paidAt:
          status === InvoiceStatus.PAID && invoice.status_transitions?.paid_at
            ? new Date(invoice.status_transitions.paid_at * 1000)
            : undefined,
      },
    });
  }

  private async onPaymentSucceeded(intent: Stripe.PaymentIntent): Promise<void> {
    const orgId = await this.lookupOrgByCustomer(intent.customer as string);
    if (!orgId) return;
    const subscription = await this.prisma.subscription.findFirst({
      where: { organizationId: orgId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    await this.prisma.payment.create({
      data: {
        organizationId: orgId,
        subscriptionId: subscription?.id ?? null,
        amountCents: intent.amount,
        currency: intent.currency?.toUpperCase() ?? 'USD',
        status: PaymentStatus.SUCCEEDED,
        provider: 'stripe',
        externalPaymentId: intent.id,
        paidAt: new Date(),
      },
    });
  }

  // ---------- helpers ----------
  private async loadOrg(organizationId: string) {
    const org = await this.prisma.organization.findFirst({
      where: { id: organizationId, deletedAt: null },
    });
    if (!org) throw new NotFoundException('organization not found');
    return org;
  }

  private async requireActiveSub(organizationId: string) {
    const sub = await this.prisma.subscription.findFirst({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!sub) throw new NotFoundException('no subscription');
    return sub;
  }

  private async lookupOrgByCustomer(customerId: string | null): Promise<string | null> {
    if (!customerId) return null;
    const sub = await this.prisma.subscription.findFirst({
      where: { externalCustomerId: customerId },
      select: { organizationId: true },
    });
    return sub?.organizationId ?? null;
  }

  private mapStripeStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
    switch (status) {
      case 'active':
        return SubscriptionStatus.ACTIVE;
      case 'trialing':
        return SubscriptionStatus.TRIALING;
      case 'past_due':
      case 'unpaid':
        return SubscriptionStatus.PAST_DUE;
      case 'canceled':
      case 'incomplete_expired':
        return SubscriptionStatus.CANCELED;
      case 'incomplete':
      case 'paused':
        return SubscriptionStatus.PAST_DUE;
      default:
        return SubscriptionStatus.EXPIRED;
    }
  }

  private mapInvoiceStatus(status: Stripe.Invoice.Status | null, eventType: string): InvoiceStatus {
    if (eventType === 'invoice.voided') return InvoiceStatus.VOID;
    if (eventType === 'invoice.payment_failed') return InvoiceStatus.OPEN;
    switch (status) {
      case 'draft':
        return InvoiceStatus.DRAFT;
      case 'open':
        return InvoiceStatus.OPEN;
      case 'paid':
        return InvoiceStatus.PAID;
      case 'void':
        return InvoiceStatus.VOID;
      case 'uncollectible':
        return InvoiceStatus.UNCOLLECTIBLE;
      default:
        return InvoiceStatus.DRAFT;
    }
  }

  private assertRole(actor: AuthenticatedUser, allowed: SystemRole[]): void {
    if (!actor.roles.some((r) => allowed.includes(r))) {
      throw new ForbiddenException(`requires one of: ${allowed.join(', ')}`);
    }
  }

  private toSubscriptionDto(sub: {
    id: string;
    organizationId: string;
    planId: string;
    plan: { tier: string; name: string };
    status: SubscriptionStatus;
    trialEndsAt: Date | null;
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
    cancelAtPeriodEnd: boolean;
    canceledAt: Date | null;
    aiCreditsBalance: number;
    createdAt: Date;
  }): SubscriptionDto {
    return {
      id: sub.id,
      organizationId: sub.organizationId,
      planId: sub.planId,
      planTier: sub.plan.tier,
      planName: sub.plan.name,
      status: sub.status,
      trialEndsAt: sub.trialEndsAt,
      currentPeriodStart: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      canceledAt: sub.canceledAt,
      aiCreditsBalance: sub.aiCreditsBalance,
      createdAt: sub.createdAt,
    };
  }

  private toInvoiceDto(inv: {
    id: string;
    stripeInvoiceId: string;
    number: string | null;
    status: InvoiceStatus;
    amountDueCents: number;
    amountPaidCents: number;
    amountRemainingCents: number;
    currency: string;
    hostedInvoiceUrl: string | null;
    pdfUrl: string | null;
    issuedAt: Date | null;
    paidAt: Date | null;
  }): InvoiceDto {
    return {
      id: inv.id,
      stripeInvoiceId: inv.stripeInvoiceId,
      number: inv.number,
      status: inv.status,
      amountDueCents: inv.amountDueCents,
      amountPaidCents: inv.amountPaidCents,
      amountRemainingCents: inv.amountRemainingCents,
      currency: inv.currency,
      hostedInvoiceUrl: inv.hostedInvoiceUrl,
      pdfUrl: inv.pdfUrl,
      issuedAt: inv.issuedAt,
      paidAt: inv.paidAt,
    };
  }
}
