import { LeadStatus } from '@prisma/client';

export interface DefaultStage {
  name: string;
  position: number;
  probability: number;
  status: LeadStatus;
}

export const DEFAULT_PIPELINE_NAME = 'Sales Pipeline';

export const DEFAULT_STAGES: DefaultStage[] = [
  { name: 'New', position: 0, probability: 10, status: LeadStatus.NEW },
  { name: 'Contacted', position: 1, probability: 25, status: LeadStatus.CONTACTED },
  { name: 'Qualified', position: 2, probability: 50, status: LeadStatus.QUALIFIED },
  { name: 'Proposal', position: 3, probability: 75, status: LeadStatus.PROPOSAL },
  { name: 'Won', position: 4, probability: 100, status: LeadStatus.WON },
  { name: 'Lost', position: 5, probability: 0, status: LeadStatus.LOST },
];

export function stageStatusFor(name: string): LeadStatus {
  return DEFAULT_STAGES.find((s) => s.name.toLowerCase() === name.toLowerCase())?.status ?? LeadStatus.NEW;
}
