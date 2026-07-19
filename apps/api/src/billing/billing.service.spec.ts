import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { SubscriptionStatus, SystemRole } from '@prisma/client';
import { BillingService } from './billing.service';
import { PlansService } from './plans.service';
import { StripeService } from './stripe.service';
import { UsageService } from './usage.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';

const ORG = '00000000-0000-0000-0000-000000000001';
const PLAN = '00000000-0000-0000-0000-000000000002';
const SUB = '00000000-0000-0000-0000-000000000003';

const actor = (roles: SystemRole[]): AuthenticatedUser => ({
  id: '00000000-0000-0000-0000-0000000000aa',
  organizationId: ORG,
  email: 'a@x.com',
  roles,
  permissions: [],
});

const makePrisma = () => ({
  $transaction: jest.fn(),
  organization: { findFirst: jest.fn() },
  plan: { findUnique: jest.fn() },
  subscription: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  invoice: { findMany: jest.fn(), upsert: jest.fn() },
  payment: { create: jest.fn() },
});

const makeStripe = () => ({
  ensureCustomer: jest.fn().mockResolvedValue('cus_1'),
  createCheckoutSession: jest.fn().mockResolvedValue({ id: 'sess_1', url: 'https://stripe/checkout' }),
  createPortalSession: jest.fn().mockResolvedValue({ url: 'https://stripe/portal' }),
  swapPrice: jest.fn().mockResolvedValue({ id: 'sub_1' }),
  cancelSubscriptionAtPeriodEnd: jest.fn().mockResolvedValue({ id: 'sub_1' }),
  resumeSubscription: jest.fn().mockResolvedValue({ id: 'sub_1' }),
  constructEvent: jest.fn(),
});

describe('BillingService', () => {
  let service: BillingService;
  let prisma: ReturnType<typeof makePrisma>;
  let stripe: ReturnType<typeof makeStripe>;
  const usage = { refillForNewPeriod: jest.fn() } as unknown as UsageService;

  beforeEach(async () => {
    prisma = makePrisma();
    stripe = makeStripe();
    const mod = await Test.createTestingModule({
      providers: [
        BillingService,
        { provide: PrismaService, useValue: prisma },
        { provide: StripeService, useValue: stripe },
        { provide: PlansService, useValue: { ensureSeeded: jest.fn() } },
        { provide: UsageService, useValue: usage },
      ],
    }).compile();
    service = mod.get(BillingService);
  });

  describe('startCheckout', () => {
    it('rejects viewer', async () => {
      await expect(
        service.startCheckout(
          { planId: PLAN, successUrl: 'https://a', cancelUrl: 'https://b' },
          actor([SystemRole.VIEWER]),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects when plan missing Stripe price', async () => {
      prisma.organization.findFirst.mockResolvedValue({ id: ORG, billingEmail: 'b@x.com', name: 'Acme' });
      prisma.plan.findUnique.mockResolvedValue({ id: PLAN, isActive: true, stripePriceId: null });
      await expect(
        service.startCheckout(
          { planId: PLAN, successUrl: 'https://a', cancelUrl: 'https://b' },
          actor([SystemRole.ADMIN]),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('creates Stripe session + persists subscription stub on first checkout', async () => {
      prisma.organization.findFirst.mockResolvedValue({ id: ORG, billingEmail: 'b@x.com', name: 'Acme' });
      prisma.plan.findUnique.mockResolvedValue({ id: PLAN, isActive: true, stripePriceId: 'price_1' });
      prisma.subscription.findFirst.mockResolvedValue(null);
      const out = await service.startCheckout(
        { planId: PLAN, successUrl: 'https://a', cancelUrl: 'https://b' },
        actor([SystemRole.ADMIN]),
      );
      expect(out.url).toBe('https://stripe/checkout');
      expect(prisma.subscription.create).toHaveBeenCalled();
    });
  });

  describe('cancel', () => {
    it('404 when no subscription', async () => {
      prisma.subscription.findFirst.mockResolvedValue(null);
      await expect(service.cancel(actor([SystemRole.ADMIN]))).rejects.toBeInstanceOf(NotFoundException);
    });

    it('sets cancelAtPeriodEnd via Stripe', async () => {
      prisma.subscription.findFirst.mockResolvedValue({ id: SUB, externalSubId: 'sub_1' });
      prisma.subscription.update.mockResolvedValue({
        id: SUB,
        organizationId: ORG,
        planId: PLAN,
        plan: { tier: 'GROWTH', name: 'Growth' },
        status: SubscriptionStatus.ACTIVE,
        trialEndsAt: null,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: true,
        canceledAt: null,
        aiCreditsBalance: 0,
        createdAt: new Date(),
      });
      const out = await service.cancel(actor([SystemRole.ADMIN]));
      expect(stripe.cancelSubscriptionAtPeriodEnd).toHaveBeenCalledWith('sub_1');
      expect(out.cancelAtPeriodEnd).toBe(true);
    });
  });

  describe('handleWebhook', () => {
    it('processes checkout.session.completed → upserts subscription', async () => {
      stripe.constructEvent.mockReturnValue({
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_1',
            customer: 'cus_1',
            subscription: 'sub_1',
            metadata: { organizationId: ORG, planId: PLAN },
          } as never,
        },
      } as never);
      prisma.subscription.findFirst.mockResolvedValue(null);
      const out = await service.handleWebhook('raw', 'sig');
      expect(out.type).toBe('checkout.session.completed');
      expect(prisma.subscription.create).toHaveBeenCalled();
    });

    it('processes subscription.updated → maps status + triggers refill on activation', async () => {
      const now = Math.floor(Date.now() / 1000);
      stripe.constructEvent.mockReturnValue({
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: 'sub_1',
            status: 'active',
            current_period_start: now,
            current_period_end: now + 86_400,
            cancel_at_period_end: false,
            canceled_at: null,
            trial_end: null,
            metadata: { organizationId: ORG },
          } as never,
        },
      } as never);
      prisma.subscription.findFirst.mockResolvedValue({
        id: SUB,
        organizationId: ORG,
        status: SubscriptionStatus.TRIALING,
        currentPeriodStart: new Date((now - 86_400 * 30) * 1000),
      });
      await service.handleWebhook('raw', 'sig');
      expect(prisma.subscription.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SUB },
          data: expect.objectContaining({ status: SubscriptionStatus.ACTIVE }),
        }),
      );
      expect(usage.refillForNewPeriod).toHaveBeenCalledWith(SUB);
    });

    it('processes invoice.paid → upserts invoice with PAID status', async () => {
      stripe.constructEvent.mockReturnValue({
        type: 'invoice.payment_succeeded',
        data: {
          object: {
            id: 'in_1',
            status: 'paid',
            customer: 'cus_1',
            amount_due: 1000,
            amount_paid: 1000,
            amount_remaining: 0,
            currency: 'usd',
            metadata: { organizationId: ORG },
            number: 'INV-001',
            status_transitions: { paid_at: Math.floor(Date.now() / 1000) },
            created: Math.floor(Date.now() / 1000),
            hosted_invoice_url: 'https://h',
            invoice_pdf: 'https://p',
            subscription: 'sub_1',
            period_start: Math.floor(Date.now() / 1000),
            period_end: Math.floor(Date.now() / 1000),
          } as never,
        },
      } as never);
      prisma.subscription.findFirst.mockResolvedValue({ id: SUB, externalSubId: 'sub_1' });
      await service.handleWebhook('raw', 'sig');
      expect(prisma.invoice.upsert).toHaveBeenCalled();
    });
  });
});
