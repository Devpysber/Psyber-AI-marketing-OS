import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { IntelligenceJobStatus } from '@prisma/client';
import { BrandContextLoader } from './brand-context.loader';
import { PrismaService } from '../prisma/prisma.service';

describe('BrandContextLoader', () => {
  let loader: BrandContextLoader;
  const prisma = {
    brand: { findFirst: jest.fn() },
    brandIntelligenceJob: { findFirst: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      providers: [BrandContextLoader, { provide: PrismaService, useValue: prisma }],
    }).compile();
    loader = mod.get(BrandContextLoader);
  });

  it('404 when brand missing', async () => {
    prisma.brand.findFirst.mockResolvedValue(null);
    await expect(loader.load('b', 'o')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns context with voice + parsed intelligence result', async () => {
    prisma.brand.findFirst.mockResolvedValue({
      name: 'Acme',
      domain: 'acme.com',
      industry: null,
      description: null,
      voice: {
        tone: 'Friendly',
        style: null,
        personality: null,
        doList: ['be concise'],
        dontList: [],
      },
    });
    prisma.brandIntelligenceJob.findFirst.mockResolvedValue({
      result: {
        metadata: { description: 'AI marketing OS' },
        services: ['SEO', 'Email'],
        keywords: [{ term: 'automation', score: 1 }, { term: 'platform', score: 0.5 }],
        tone: { dominant: 'professional' },
      },
    });
    const out = await loader.load('b', 'o');
    expect(out.voice?.tone).toBe('Friendly');
    expect(out.intelligence?.services).toEqual(['SEO', 'Email']);
    expect(out.intelligence?.keywords).toEqual(['automation', 'platform']);
    expect(out.intelligence?.toneDominant).toBe('professional');
    expect(prisma.brandIntelligenceJob.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { brandId: 'b', status: IntelligenceJobStatus.COMPLETED },
      }),
    );
  });

  it('handles missing intelligence gracefully', async () => {
    prisma.brand.findFirst.mockResolvedValue({
      name: 'Acme',
      domain: null,
      industry: null,
      description: null,
      voice: null,
    });
    prisma.brandIntelligenceJob.findFirst.mockResolvedValue(null);
    const out = await loader.load('b', 'o');
    expect(out.intelligence).toBeNull();
    expect(out.voice).toBeNull();
  });
});
